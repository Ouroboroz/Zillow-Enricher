import { ApiOrchestrator } from './ApiOrchestrator.js';
import { CacheManager } from './CacheManager.js';
import { MSG } from '../shared/messaging.js';

const orchestrator = new ApiOrchestrator();
const cacheManager = new CacheManager();

cacheManager.prune();

// Single listener — multiple addListener calls cause "message channel closed" errors
// in MV3 because Chrome can't track which listener owns the response channel.
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type, payload } = message;

  if (type === MSG.ENRICH_TRANSIT) {
    orchestrator
      .enrichTransit(payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message ?? String(err) }));
    return true;
  }

  if (type === MSG.ENRICH_GROCERIES) {
    orchestrator
      .enrichGroceries(payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message ?? String(err) }));
    return true;
  }

  if (type === MSG.INVALIDATE_LISTING) {
    cacheManager
      .invalidate(payload.zpid)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message ?? String(err) }));
    return true;
  }

  return false; // unhandled message types
});
