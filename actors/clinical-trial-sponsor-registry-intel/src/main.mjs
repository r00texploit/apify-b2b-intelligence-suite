import { Actor, log } from 'apify';
import { runActorEntrypoint } from './runtime.mjs';
import { validateClinicalTrialsInput, runClinicalTrialsAdapter } from './adapter.mjs';

await runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs: 240,
  eventName: 'trial-record',
  maxBytes: 2 * 1024 * 1024,
  maxPerMinute: 30,
  minIntervalMs: 0,
  maxRetries: 1,
  validateInput: validateClinicalTrialsInput,
  runAdapter: runClinicalTrialsAdapter,
});
