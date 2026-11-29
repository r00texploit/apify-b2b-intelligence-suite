import { Actor, log } from 'apify';
import { runActorEntrypoint } from './runtime.mjs';
import { validateGleifInput, runGleifAdapter } from './adapter.mjs';

await runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs: 180,
  eventName: 'lei-record',
  maxBytes: 2 * 1024 * 1024,
  maxPerMinute: 30,
  minIntervalMs: 2000,
  maxRetries: 1,
  validateInput: validateGleifInput,
  runAdapter: runGleifAdapter,
});
