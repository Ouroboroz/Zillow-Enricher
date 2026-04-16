export const MSG = {
  ENRICH_TRANSIT:     'ENRICH_TRANSIT',
  ENRICH_GROCERIES:   'ENRICH_GROCERIES',
  INVALIDATE_LISTING: 'INVALIDATE_LISTING',
  SETTINGS_CHANGED:   'SETTINGS_CHANGED',
};

/**
 * Sends a typed message to the background service worker.
 * Returns a Promise that resolves with the response.
 */
export function sendToBackground(type, payload = {}) {
  return chrome.runtime.sendMessage({ type, payload });
}

/**
 * Registers a handler for a specific message type in the background worker.
 * The handler receives (payload, sender) and should return a value or Promise.
 */
export function onMessage(type, handler) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type !== type) return false;
    const result = handler(message.payload, sender);
    if (result instanceof Promise) {
      result.then(sendResponse).catch((err) => {
        sendResponse({ error: err.message ?? String(err) });
      });
      return true; // keep channel open for async response
    }
    sendResponse(result);
    return false;
  });
}
