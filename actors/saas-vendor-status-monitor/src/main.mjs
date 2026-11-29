import { Actor, log } from 'apify';
import { runActorEntrypoint } from './runtime.mjs';
import { validateStatusMonitorInput, runStatusMonitorAdapter } from './adapter.mjs';

await runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs: 120,
  eventName: 'vendor-status',
  maxBytes: 2 * 1024 * 1024,
  maxPerMinute: 6,
  minIntervalMs: 0,
  maxRetries: 1,
  validateInput: validateStatusMonitorInput,
  runAdapter: runStatusMonitorAdapter,
});
