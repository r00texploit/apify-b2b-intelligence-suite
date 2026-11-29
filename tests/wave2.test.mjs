import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createHttpClient, createEmitter, ValidationError } from '../actors/gleif-lei-registry-enricher/src/runtime.mjs';
import {
  isValidIso17442Lei,
  validateGleifInput,
  runGleifAdapter,
} from '../actors/gleif-lei-registry-enricher/src/adapter.mjs';
import {
  formatUsdAmount,
  validateUsaSpendingInput,
  buildUsaSpendingPayload,
  runUsaSpendingAdapter,
} from '../actors/us-federal-contract-award-intel/src/adapter.mjs';
import {
  normalizePypiName,
  parsePackageSpec,
  validatePackagesInput,
  runPackagesAdapter,
} from '../actors/npm-pypi-package-metadata-intel/src/adapter.mjs';
import {
  validateStatusMonitorInput,
  mapStatusSummary,
  runStatusMonitorAdapter,
} from '../actors/saas-vendor-status-monitor/src/adapter.mjs';
import {
  validateClinicalTrialsInput,
  buildCtGovUrl,
  runClinicalTrialsAdapter,
} from '../actors/clinical-trial-sponsor-registry-intel/src/adapter.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

const WAVE2_SLUGS = [
  'gleif-lei-registry-enricher',
  'us-federal-contract-award-intel',
  'npm-pypi-package-metadata-intel',
  'saas-vendor-status-monitor',
  'clinical-trial-sponsor-registry-intel',
];

function makeMockActor({ maxCharge = Infinity, failOnPush = false } = {}) {
  const pushed = [];
  let charged = 0;
  return {
    pushed,
    getChargingManager() {
      return {
        isInitialized: true,
        calculateMaxEventChargeCountWithinLimit() {
          return Number.isFinite(maxCharge) ? Math.max(0, maxCharge - charged) : Infinity;
        },
      };
    },
    async pushData(row) {
      if (failOnPush) throw new Error('Simulated dataset write interruption');
      if (Number.isFinite(maxCharge) && charged >= maxCharge) {
        return { chargedCount: 0, eventChargeLimitReached: true, chargeableWithinLimit: {} };
      }
      pushed.push(row);
      charged += 1;
      return {
        chargedCount: 1,
        eventChargeLimitReached: Number.isFinite(maxCharge) && charged >= maxCharge,
        chargeableWithinLimit: {},
      };
    },
  };
}

function makeMockResponse(status, bodyObjOrString, headers = {}) {
  const raw = typeof bodyObjOrString === 'string' ? bodyObjOrString : JSON.stringify(bodyObjOrString);
  const bytes = new TextEncoder().encode(raw);
  const hMap = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  return {
    status,
    headers: { get: (k) => hMap.get(k.toLowerCase()) ?? null },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }),
  };
}

function assertScalarRowContract(row) {
  assert.equal(row.schemaVersion, 1);
  assert.equal(typeof row.rowId, 'string');
  assert.ok(row.rowId.length > 0);
  assert.equal(typeof row.sourceUrl, 'string');
  assert.equal(typeof row.observedAt, 'string');
  assert.equal(row.status, 'ok');
  for (const [k, v] of Object.entries(row)) {
    const valid = v === null || ['string', 'number', 'boolean'].includes(typeof v);
    assert.ok(valid, `Field ${k} must be top-level scalar or null, got ${typeof v}`);
  }
}

test('All 5 Wave 2 Actor JSON manifests and schemas are valid and self-contained', () => {
  for (const slug of WAVE2_SLUGS) {
    const dir = path.join(REPO_ROOT, 'actors', slug);
    const actorJson = JSON.parse(fs.readFileSync(path.join(dir, '.actor/actor.json'), 'utf8'));
    const inputSchema = JSON.parse(fs.readFileSync(path.join(dir, '.actor/input_schema.json'), 'utf8'));
    const outputSchema = JSON.parse(fs.readFileSync(path.join(dir, '.actor/output_schema.json'), 'utf8'));
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));

    assert.equal(actorJson.name, slug);
    assert.equal(actorJson.output, './output_schema.json');
    assert.equal(inputSchema.schemaVersion, 1);
    assert.ok(inputSchema.properties.requestTimeoutMs);
    assert.equal(outputSchema.actorOutputSchemaVersion, 1);
    assert.ok(outputSchema.properties.dataset);
    assert.ok(outputSchema.properties.runSummary);
    assert.equal(pkg.type, 'module');
    assert.ok(fs.existsSync(path.join(dir, 'src/runtime.mjs')));
    assert.ok(fs.existsSync(path.join(dir, 'src/adapter.mjs')));
    assert.ok(fs.existsSync(path.join(dir, 'src/main.mjs')));
    assert.ok(fs.existsSync(path.join(dir, 'Dockerfile')));
  }
});

test('Runtime HTTP: handles 404, 403, paced 429 retry, 429 block, oversized body, malformed JSON, redirect, timeout', async () => {
  const noopSleep = async () => {};

  // 404 clean miss
  const c404 = createHttpClient({
    fetchImpl: async () => makeMockResponse(404, { error: 'missing' }),
    sleepImpl: noopSleep,
  });
  const r404 = await c404.requestJson('https://api.example.com/item/1');
  assert.equal(r404.ok, false);
  assert.equal(r404.notFound, true);
  assert.equal(r404.code, 'NOT_FOUND');

  // 403 access denied (no retry)
  let calls403 = 0;
  const c403 = createHttpClient({
    fetchImpl: async () => {
      calls403 += 1;
      return makeMockResponse(403, 'Forbidden');
    },
    sleepImpl: noopSleep,
  });
  const r403 = await c403.requestJson('https://api.example.com/item/1');
  assert.equal(r403.code, 'ACCESS_DENIED');
  assert.equal(calls403, 1);

  // 302 redirect blocked
  const c302 = createHttpClient({
    fetchImpl: async () => makeMockResponse(302, '', { location: 'https://evil.example.com' }),
    sleepImpl: noopSleep,
  });
  const r302 = await c302.requestJson('https://api.example.com/item/1');
  assert.equal(r302.code, 'REDIRECT_BLOCKED');

  // Paced 429 succeeds on single retry
  let calls429Ok = 0;
  const c429Ok = createHttpClient({
    fetchImpl: async () => {
      calls429Ok += 1;
      if (calls429Ok === 1) return makeMockResponse(429, 'slow down', { 'retry-after': '1' });
      return makeMockResponse(200, { hello: 'world' });
    },
    sleepImpl: noopSleep,
  });
  const r429Ok = await c429Ok.requestJson('https://api.example.com/ok');
  assert.equal(r429Ok.ok, true);
  assert.equal(calls429Ok, 2);

  // Repeated 429 blocks origin for remainder of run
  let calls429Fail = 0;
  const c429Fail = createHttpClient({
    fetchImpl: async () => {
      calls429Fail += 1;
      return makeMockResponse(429, 'rate limited', { 'retry-after': '1' });
    },
    sleepImpl: noopSleep,
  });
  const r429First = await c429Fail.requestJson('https://api.example.com/a');
  assert.equal(r429First.code, 'RATE_LIMITED');
  assert.equal(c429Fail.isOriginBlocked('https://api.example.com'), true);
  const r429Second = await c429Fail.requestJson('https://api.example.com/b');
  assert.equal(r429Second.code, 'RATE_LIMITED');
  assert.equal(calls429Fail, 2); // did not hit network a 3rd time

  // Oversized response body
  const cBig = createHttpClient({
    maxBytes: 64,
    fetchImpl: async () => makeMockResponse(200, JSON.stringify({ data: 'x'.repeat(200) })),
    sleepImpl: noopSleep,
  });
  const rBig = await cBig.requestJson('https://api.example.com/big');
  assert.equal(rBig.code, 'RESPONSE_TOO_LARGE');

  // Malformed JSON
  const cBadJson = createHttpClient({
    fetchImpl: async () => makeMockResponse(200, '{not valid json'),
    sleepImpl: noopSleep,
  });
  const rBadJson = await cBadJson.requestJson('https://api.example.com/bad');
  assert.equal(rBadJson.code, 'INVALID_JSON');

  // Timeout
  const cTimeout = createHttpClient({
    requestTimeoutMs: 50,
    maxRetries: 0,
    fetchImpl: async (_url, { signal }) =>
      new Promise((_res, rej) => {
        signal.addEventListener('abort', () => {
          const e = new Error('Aborted');
          e.name = 'AbortError';
          rej(e);
        });
      }),
    sleepImpl: noopSleep,
  });
  const rTimeout = await cTimeout.requestJson('https://api.example.com/slow');
  assert.equal(rTimeout.code, 'TIMEOUT');
});

test('PPE Emitter: dedupe, maxRows, 1-row budget limit, and storage failure without paid retry', async () => {
  // 1-row charge budget + dedupe
  const actorBudget = makeMockActor({ maxCharge: 1 });
  const em1 = createEmitter({ actor: actorBudget, eventName: 'test-event', maxRows: 10 });
  const a = await em1.emitRow({ schemaVersion: 1, rowId: 'r:1', sourceUrl: 'https://x', observedAt: '2026-11-29T00:00:00Z', status: 'ok' });
  const dup = await em1.emitRow({ schemaVersion: 1, rowId: 'r:1', sourceUrl: 'https://x', observedAt: '2026-11-29T00:00:00Z', status: 'ok' });
  const b = await em1.emitRow({ schemaVersion: 1, rowId: 'r:2', sourceUrl: 'https://x', observedAt: '2026-11-29T00:00:00Z', status: 'ok' });
  assert.equal(a.emitted, true);
  assert.equal(dup.duplicate, true);
  assert.equal(b.chargeLimitReached, true);
  const sum1 = em1.buildSummary('completed');
  assert.equal(sum1.outcome, 'partial');
  assert.equal(sum1.stopReason, 'charge_limit');
  assert.equal(sum1.emittedCount, 1);
  assert.equal(sum1.chargedCount, 1);
  assert.equal(sum1.duplicateCount, 1);

  // Storage interruption never retries paid write
  const actorFail = makeMockActor({ failOnPush: true });
  const em2 = createEmitter({ actor: actorFail, eventName: 'test-event', maxRows: 10 });
  const f = await em2.emitRow({ schemaVersion: 1, rowId: 'r:1', sourceUrl: 'https://x', observedAt: '2026-11-29T00:00:00Z', status: 'ok' });
  assert.equal(f.storageError, true);
  const sum2 = em2.buildSummary('completed');
  assert.equal(sum2.outcome, 'failed');
  assert.equal(sum2.stopReason, 'storage_error');
  assert.equal(sum2.emittedCount, 0);
});

test('Actor 1 (GLEIF): ISO 17442 validation, cross-country same-name candidates, LEI dedupe', async () => {
  assert.equal(isValidIso17442Lei('HWUPKR0MPOU8FGXBT394'), true);
  assert.equal(isValidIso17442Lei('HWUPKR0MPOU8FGXBT395'), false);
  assert.throws(() => validateGleifInput({ leis: [], legalNames: [] }), ValidationError);
  assert.throws(() => validateGleifInput({ leis: ['BADLEI'] }), ValidationError);

  const cfg = validateGleifInput({
    leis: ['hwupkr0mpou8fgxbt394'],
    legalNames: ['Apple Inc.'],
    country: 'us',
    maxMatchesPerName: 5,
    maxRows: 10,
  });
  assert.deepEqual(cfg.leis, ['HWUPKR0MPOU8FGXBT394']);
  assert.equal(cfg.country, 'US');

  const appleFixture = {
    id: 'HWUPKR0MPOU8FGXBT394',
    attributes: {
      lei: 'HWUPKR0MPOU8FGXBT394',
      entity: {
        legalName: { name: 'Apple Inc.' },
        legalAddress: { country: 'US', city: 'Glendale', postalCode: '91203' },
        headquartersAddress: { country: 'US' },
        jurisdiction: 'US-CA',
        legalForm: { id: 'H1UM' },
        registeredAt: { id: 'RA000598' },
        registeredAs: '806592',
        status: 'ACTIVE',
      },
      registration: {
        status: 'ISSUED',
        initialRegistrationDate: '2012-06-06T15:53:00Z',
        lastUpdateDate: '2026-03-03T16:34:33Z',
        nextRenewalDate: '2027-03-08T17:27:20Z',
      },
    },
  };
  const appleSubFixture = {
    id: '5493001KJTIIGC8Y1R12',
    attributes: {
      lei: '5493001KJTIIGC8Y1R12',
      entity: {
        legalName: { name: 'Apple Distribution International Limited' },
        legalAddress: { country: 'US', city: 'Austin', postalCode: '78727' },
        headquartersAddress: { country: 'IE' },
        jurisdiction: 'IE',
        legalForm: { id: 'D524' },
        registeredAt: { id: 'RA000402' },
        registeredAs: '470672',
        status: 'ACTIVE',
      },
      registration: { status: 'LAPSED', initialRegistrationDate: '2015-01-01T00:00:00Z' },
    },
  };

  const httpClient = createHttpClient({
    minIntervalMs: 0,
    fetchImpl: async (url) => {
      if (url.endsWith('/HWUPKR0MPOU8FGXBT394')) return makeMockResponse(200, { data: appleFixture });
      return makeMockResponse(200, { data: [appleFixture, appleSubFixture], links: {} });
    },
  });
  const actor = makeMockActor();
  const emitter = createEmitter({ actor, eventName: 'lei-record', maxRows: cfg.maxRows });
  const stop = await runGleifAdapter({ config: cfg, httpClient, emitter });
  assert.equal(stop, 'completed');
  assert.equal(actor.pushed.length, 2);
  assert.equal(actor.pushed[0].matchType, 'lei');
  assert.equal(actor.pushed[1].matchType, 'nameCandidate');
  assert.equal(actor.pushed[1].registrationStatus, 'LAPSED');
  assert.equal(emitter.getState().duplicateCount, 1); // exact LEI won over search duplicate
  actor.pushed.forEach(assertScalarRowContract);
});

test('Actor 2 (USAspending): date/NAICS validation, null classifications, cursor pagination & repeat guard', async () => {
  assert.equal(formatUsdAmount(42157425910.2), '42157425910.20');
  assert.equal(formatUsdAmount(-125.5), '-125.50');
  assert.equal(formatUsdAmount(null), null);
  assert.throws(() => validateUsaSpendingInput({ startDate: '2025-02-30', endDate: '2025-03-01' }), { name: 'ValidationError' });
  assert.throws(() => validateUsaSpendingInput({ startDate: '2024-01-01', endDate: '2025-02-01' }), { name: 'ValidationError' });

  const cfgNoNaics = validateUsaSpendingInput({ startDate: '2025-10-01', endDate: '2025-10-31', naicsCodes: [] });
  const pNoNaics = buildUsaSpendingPayload(cfgNoNaics, 1);
  assert.equal(pNoNaics.filters.naics_codes, undefined);

  const cfg = validateUsaSpendingInput({ startDate: '2025-10-01', endDate: '2025-10-31', naicsCodes: ['54'], maxRows: 10 });
  const p1 = buildUsaSpendingPayload(cfg, 1);
  assert.deepEqual(p1.filters.naics_codes, { require: [54] });

  let reqCount = 0;
  const httpClient = createHttpClient({
    fetchImpl: async (_url, opts) => {
      reqCount += 1;
      const body = JSON.parse(opts.body);
      if (body.page === 1) {
        return makeMockResponse(200, {
          results: [
            {
              internal_id: 101,
              generated_internal_id: 'CONT_AWD_1',
              'Award ID': 'A1',
              'Recipient Name': 'ACME GOV LLC',
              'Award Amount': 123456.7,
              'Awarding Agency': 'DoD',
              'Awarding Sub Agency': 'Army',
              'Contract Award Type': 'DEFINITIVE CONTRACT',
              'Start Date': '2025-10-05',
              'End Date': '2026-10-04',
              Description: 'Cloud ops',
              'NAICS Code': null,
              'PSC Code': null,
            },
          ],
          page_metadata: { page: 1, hasNext: true, last_record_unique_id: 101, last_record_sort_value: '123456.7' },
        });
      }
      // Repeat same cursor on page 2 to verify cursor loop guard
      return makeMockResponse(200, {
        results: [
          {
            internal_id: 102,
            generated_internal_id: 'CONT_AWD_2',
            'Award ID': 'A2',
            'Recipient Name': 'BETA INC',
            'Award Amount': 99000,
            'Awarding Agency': 'GSA',
            'Awarding Sub Agency': null,
            'Contract Award Type': 'DELIVERY ORDER',
            'Start Date': '2025-10-06',
            'End Date': null,
            Description: null,
            'NAICS Code': '541511',
            'PSC Code': 'DA01',
          },
        ],
        page_metadata: { page: 2, hasNext: true, last_record_unique_id: 101, last_record_sort_value: '123456.7' },
      });
    },
  });

  const actor = makeMockActor();
  const emitter = createEmitter({ actor, eventName: 'contract-award', maxRows: cfg.maxRows });
  await runUsaSpendingAdapter({ config: cfg, httpClient, emitter });
  assert.equal(reqCount, 2);
  assert.equal(actor.pushed.length, 2);
  assert.equal(actor.pushed[0].naicsCode, null);
  assert.equal(actor.pushed[0].awardAmountUsd, '123456.70');
  assert.equal(emitter.buildSummary().outcome, 'partial');
  assert.equal(emitter.buildSummary().errors[0].code, 'CURSOR_REPEAT');
  actor.pushed.forEach(assertScalarRowContract);
});

test('Actor 3 (npm & PyPI): PEP 503 normalization, range rejection, latest+exact dedupe', async () => {
  assert.equal(normalizePypiName('Requests_Toolbelt.Extra'), 'requests-toolbelt-extra');
  assert.throws(() => parsePackageSpec('npm:lodash@^4.17.0'), { name: 'ValidationError' });
  assert.throws(() => parsePackageSpec('pypi:requests>=2.30'), { name: 'ValidationError' });

  const cfg = validatePackagesInput({
    packages: ['npm:@types/node@22.0.0', 'pypi:Requests', 'pypi:requests==2.32.5'],
  });

  const httpClient = createHttpClient({
    fetchImpl: async (url) => {
      if (url.includes('registry.npmjs.org/@types%2Fnode/22.0.0')) {
        return makeMockResponse(200, {
          name: '@types/node',
          version: '22.0.0',
          description: 'Node types',
          license: 'MIT',
          engines: { node: '>=18' },
          dependencies: { 'undici-types': '~6.19.2' },
        });
      }
      // Both latest and exact resolve to 2.32.5 => dedupe by rowId!
      return makeMockResponse(200, {
        info: {
          name: 'requests',
          version: '2.32.5',
          summary: 'Python HTTP',
          license_expression: 'Apache-2.0',
          requires_python: '>=3.9',
          requires_dist: ['urllib3>=1.21.1', 'certifi>=2017.4.17'],
        },
        urls: [
          { yanked: false, upload_time_iso_8601: '2025-08-18T10:00:00Z' },
          { yanked: false, upload_time_iso_8601: '2025-08-18T09:55:00Z' },
        ],
      });
    },
  });

  const actor = makeMockActor();
  const emitter = createEmitter({ actor, eventName: 'package-version', maxRows: cfg.maxRows });
  await runPackagesAdapter({ config: cfg, httpClient, emitter });
  assert.equal(actor.pushed.length, 2); // requests latest & exact deduped to 1 row
  assert.equal(emitter.getState().duplicateCount, 1);
  const pyRow = actor.pushed.find((r) => r.ecosystem === 'pypi');
  assert.equal(pyRow.artifactFirstUploadedAt, '2025-08-18T09:55:00.000Z');
  assert.equal(pyRow.allFilesYanked, false);
  actor.pushed.forEach(assertScalarRowContract);
});

test('Actor 4 (Status Monitor): allowlist enforcement, empty components, leaf counts, incident tie-breaker', async () => {
  assert.throws(() => validateStatusMonitorInput({ statusPageOrigins: ['https://evil.example.com'] }), { name: 'ValidationError' });
  assert.throws(() => validateStatusMonitorInput({ statusPageOrigins: ['http://status.atlassian.com'] }), { name: 'ValidationError' });
  assert.throws(() => validateStatusMonitorInput({ statusPageOrigins: ['https://status.atlassian.com/api/v2/summary.json'] }), { name: 'ValidationError' });

  const cfg = validateStatusMonitorInput({
    statusPageOrigins: ['https://status.atlassian.com', 'https://www.githubstatus.com'],
    includeScheduledMaintenance: false,
  });

  const httpClient = createHttpClient({
    fetchImpl: async (url) => {
      if (url.startsWith('https://status.atlassian.com')) {
        return makeMockResponse(200, {
          page: { id: '0f54fx204jpt', name: 'Atlassian', updated_at: '2026-11-28T18:24:12Z' },
          status: { indicator: 'none', description: 'All Systems Operational' },
          components: [],
          incidents: [],
          scheduled_maintenances: [{ status: 'scheduled' }],
        });
      }
      return makeMockResponse(200, {
        page: { id: 'kctbh9vrtdwd', name: 'GitHub', updated_at: '2026-11-28T18:24:10Z' },
        status: { indicator: 'minor', description: 'Minor Service Outage' },
        components: [
          { id: 'grp1', group: true, status: 'partial_outage' }, // ignored group
          { id: 'c1', group: false, status: 'operational' },
          { id: 'c2', group: false, status: 'degraded_performance' },
        ],
        incidents: [
          { id: 'inc-a', status: 'investigating', impact: 'minor', name: 'Incident A', updated_at: '2026-11-28T18:20:00Z', shortlink: 'https://stspg.io/a' },
          { id: 'inc-b', status: 'identified', impact: 'major', name: 'Incident B', updated_at: '2026-11-28T18:20:00Z', shortlink: 'http://insecure.example/b' },
          { id: 'inc-old', status: 'resolved', impact: 'minor', name: 'Resolved', updated_at: '2026-11-28T19:00:00Z', shortlink: 'https://stspg.io/c' },
        ],
        scheduled_maintenances: [],
      });
    },
  });

  const actor = makeMockActor();
  const emitter = createEmitter({ actor, eventName: 'vendor-status', maxRows: cfg.maxRows });
  await runStatusMonitorAdapter({ config: cfg, httpClient, emitter });
  assert.equal(actor.pushed.length, 2);
  const atl = actor.pushed.find((r) => r.vendorKey === 'atlassian');
  assert.equal(atl.componentCount, 0);
  assert.equal(atl.activeMaintenanceCount, null);
  assert.equal(atl.scheduledMaintenanceCount, null);
  const gh = actor.pushed.find((r) => r.vendorKey === 'github');
  assert.equal(gh.componentCount, 2);
  assert.equal(gh.affectedComponentCount, 1);
  assert.equal(gh.unresolvedIncidentCount, 2);
  assert.equal(gh.latestIncidentId, 'inc-b'); // tie-breaker on id descending
  assert.equal(gh.latestIncidentUrl, null); // non-HTTPS stripped
  actor.pushed.forEach(assertScalarRowContract);
});

test('Actor 5 (ClinicalTrials): validation, leadSponsor exact filter, phases pipe-join, token repeat guard', async () => {
  assert.throws(() => validateClinicalTrialsInput({ sponsorQuery: 'Pfizer', lastUpdateFrom: '2099-01-01' }, '2026-11-29'), { name: 'ValidationError' });
  assert.throws(() => validateClinicalTrialsInput({ sponsorQuery: 'Pfizer', statuses: ['INVALID_STATUS'] }), { name: 'ValidationError' });

  const cfg = validateClinicalTrialsInput(
    {
      sponsorQuery: 'Pfizer',
      leadSponsorExactName: '  pfizer  ',
      statuses: ['RECRUITING'],
      lastUpdateFrom: '2025-01-01',
      maxRows: 10,
    },
    '2026-11-29'
  );
  const builtUrl = buildCtGovUrl(cfg);
  assert.ok(builtUrl.includes('query.spons=Pfizer'));
  assert.ok(builtUrl.includes('filter.overallStatus=RECRUITING'));

  const httpClient = createHttpClient({
    fetchImpl: async () =>
      makeMockResponse(200, {
        studies: [
          {
            protocolSection: {
              identificationModule: { nctId: 'NCT07363694', briefTitle: 'Study One' },
              statusModule: { overallStatus: 'RECRUITING', lastUpdatePostDateStruct: { date: '2026-11-27' } },
              sponsorCollaboratorsModule: { leadSponsor: { name: 'Pfizer' } },
              designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE2', 'PHASE3'] },
            },
          },
          {
            protocolSection: {
              identificationModule: { nctId: 'NCT03577197', briefTitle: 'Collaborator Study' },
              statusModule: { overallStatus: 'RECRUITING', lastUpdatePostDateStruct: { date: '2026-11-27' } },
              sponsorCollaboratorsModule: { leadSponsor: { name: 'Other Hospital' } },
              designModule: { studyType: 'OBSERVATIONAL' },
            },
          },
        ],
      }),
  });

  const actor = makeMockActor();
  const emitter = createEmitter({ actor, eventName: 'trial-record', maxRows: cfg.maxRows });
  await runClinicalTrialsAdapter({ config: cfg, httpClient, emitter });
  assert.equal(actor.pushed.length, 1);
  assert.equal(actor.pushed[0].nctId, 'NCT07363694');
  assert.equal(actor.pushed[0].phases, 'PHASE2|PHASE3');
  actor.pushed.forEach(assertScalarRowContract);
});

test('Live smoke integration across all 5 Wave 2 Actors against real public APIs', async () => {
  // 1. GLEIF live
  {
    const cfg = validateGleifInput({ leis: ['HWUPKR0MPOU8FGXBT394'], legalNames: [], maxRows: 2 });
    const actor = makeMockActor();
    const emitter = createEmitter({ actor, eventName: 'lei-record', maxRows: cfg.maxRows });
    const httpClient = createHttpClient({ maxBytes: 2 * 1024 * 1024, requestTimeoutMs: 10000, maxPerMinute: 30, minIntervalMs: 0 });
    await runGleifAdapter({ config: cfg, httpClient, emitter });
    assert.equal(actor.pushed.length, 1);
    assert.equal(actor.pushed[0].lei, 'HWUPKR0MPOU8FGXBT394');
    assertScalarRowContract(actor.pushed[0]);
  }

  // 2. USAspending live
  {
    const cfg = validateUsaSpendingInput({ startDate: '2025-10-01', endDate: '2025-10-31', naicsCodes: ['54'], maxRows: 3 });
    const actor = makeMockActor();
    const emitter = createEmitter({ actor, eventName: 'contract-award', maxRows: cfg.maxRows });
    const httpClient = createHttpClient({ maxBytes: 2 * 1024 * 1024, requestTimeoutMs: 10000, maxPerMinute: 30 });
    await runUsaSpendingAdapter({ config: cfg, httpClient, emitter });
    assert.equal(actor.pushed.length, 3);
    actor.pushed.forEach(assertScalarRowContract);
  }

  // 3. npm & PyPI live
  {
    const cfg = validatePackagesInput({ packages: ['npm:lodash', 'npm:@types/node@22.0.0', 'pypi:requests'], maxRows: 5 });
    const actor = makeMockActor();
    const emitter = createEmitter({ actor, eventName: 'package-version', maxRows: cfg.maxRows });
    const httpClient = createHttpClient({ maxBytes: 4 * 1024 * 1024, requestTimeoutMs: 10000, maxPerMinute: 60 });
    await runPackagesAdapter({ config: cfg, httpClient, emitter });
    assert.equal(actor.pushed.length, 3);
    actor.pushed.forEach(assertScalarRowContract);
  }

  // 4. SaaS Status Monitor live
  {
    const cfg = validateStatusMonitorInput({
      statusPageOrigins: ['https://status.atlassian.com', 'https://www.githubstatus.com'],
      maxRows: 5,
    });
    const actor = makeMockActor();
    const emitter = createEmitter({ actor, eventName: 'vendor-status', maxRows: cfg.maxRows });
    const httpClient = createHttpClient({ maxBytes: 2 * 1024 * 1024, requestTimeoutMs: 10000, maxPerMinute: 6 });
    await runStatusMonitorAdapter({ config: cfg, httpClient, emitter });
    assert.equal(actor.pushed.length, 2);
    actor.pushed.forEach(assertScalarRowContract);
  }

  // 5. ClinicalTrials.gov live
  {
    const cfg = validateClinicalTrialsInput({ sponsorQuery: 'Pfizer', leadSponsorExactName: 'Pfizer', statuses: ['RECRUITING'], maxRows: 3 });
    const actor = makeMockActor();
    const emitter = createEmitter({ actor, eventName: 'trial-record', maxRows: cfg.maxRows });
    const httpClient = createHttpClient({ maxBytes: 2 * 1024 * 1024, requestTimeoutMs: 10000, maxPerMinute: 30 });
    await runClinicalTrialsAdapter({ config: cfg, httpClient, emitter });
    assert.ok(actor.pushed.length >= 1);
    actor.pushed.forEach(assertScalarRowContract);
  }
});
