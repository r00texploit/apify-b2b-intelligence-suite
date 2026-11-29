import { Actor, log } from 'apify';
import { runActorEntrypoint } from './runtime.mjs';
import { validatePackagesInput, runPackagesAdapter } from './adapter.mjs';

await runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs: 240,
  eventName: 'package-version',
  maxBytes: 4 * 1024 * 1024,
  maxPerMinute: 60,
  minIntervalMs: 0,
  maxRetries: 1,
  validateInput: validatePackagesInput,
  runAdapter: runPackagesAdapter,
});
