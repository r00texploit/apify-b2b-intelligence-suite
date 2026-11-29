import { Actor, log } from 'apify';
import { runActorEntrypoint } from './runtime.mjs';
import { validateUsaSpendingInput, runUsaSpendingAdapter } from './adapter.mjs';

await runActorEntrypoint({
  Actor,
  log,
  defaultTimeoutSecs: 360,
  eventName: 'contract-award',
  maxBytes: 2 * 1024 * 1024,
  maxPerMinute: 30,
  minIntervalMs: 0,
  maxRetries: 1,
  validateInput: validateUsaSpendingInput,
  runAdapter: runUsaSpendingAdapter,
});
