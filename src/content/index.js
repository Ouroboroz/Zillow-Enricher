import { ZillowPageParser } from './ZillowPageParser.js';
import { PanelInjector } from './PanelInjector.js';
import { MSG } from '../shared/messaging.js';

const parser  = new ZillowPageParser();
const injector = new PanelInjector();

// ── Messaging ─────────────────────────────────────────────────────────────────

function isContextInvalidated(err) {
  return err?.message?.includes('Extension context invalidated');
}

async function sendMsg(type, payload) {
  try {
    return await chrome.runtime.sendMessage({ type, payload });
  } catch (err) {
    if (isContextInvalidated(err)) {
      injector.cleanup();
      navObserver.disconnect();
      return null;
    }
    throw err;
  }
}

// ── Enrichment ────────────────────────────────────────────────────────────────

async function enrich(listing) {
  const myNav = navCount; // snapshot before any async gap
  const { zpid, lat, lng } = listing;

  // Helper: send a message and drop the response if the user has navigated away.
  async function fetch(type) {
    const resp = await sendMsg(type, { zpid, lat, lng });
    if (resp === null || navCount !== myNav) return null; // context gone or nav superseded
    return resp;
  }

  // Transit and groceries are independent — fire both immediately and update
  // each panel section as its response arrives rather than waiting for both.
  const handleTransit = async () => {
    const resp = await fetch(MSG.ENRICH_TRANSIT);
    if (!resp) return;
    if (!resp.ok) {
      const msg = resp.error?.includes('not configured')
        ? 'Open the extension popup to configure settings.'
        : `Error: ${resp.error}`;
      injector.showError(msg);
      return;
    }
    injector.injectTransit(resp.data);
  };

  const handleGroceries = async () => {
    const resp = await fetch(MSG.ENRICH_GROCERIES);
    if (!resp) return;
    if (!resp.ok) {
      const msg = resp.error?.includes('not configured')
        ? 'Open the extension popup to configure settings.'
        : `Error: ${resp.error}`;
      injector.showError(msg);
      return;
    }
    injector.injectGroceries(resp.data);

    if (resp.data.groceriesFailed) {
      document.getElementById('ze-reload-groceries')?.addEventListener('click', async () => {
        injector.showGroceriesLoading();
        // Grocery failures are never cached, so a plain re-request hits the API.
        const retryResp = await sendMsg(MSG.ENRICH_GROCERIES, { zpid, lat, lng });
        if (retryResp?.ok) injector.injectGroceries(retryResp.data);
      });
    }
  };

  await Promise.all([handleTransit(), handleGroceries()]);
}

// ── Initial load ──────────────────────────────────────────────────────────────
// Called once on script injection (full page load or first content script run).
// Always opens the panel so the user immediately sees data without having to
// click the toggle tab.

async function run() {
  if (!parser.isDetailPage()) {
    injector.cleanup();
    return;
  }
  injector.showLoading(true); // always open on arrival
  const listing = await parser.parse();
  if (!listing) {
    console.warn('[ZillowEnricher] Could not parse listing data — skipping');
    return;
  }
  console.log('[ZillowEnricher] Listing found:', listing.address ?? listing.zpid);
  await enrich(listing);
}

run();

// ── SPA navigation ────────────────────────────────────────────────────────────
//
// Zillow is a Next.js SPA. Navigating between listings happens in two stages:
//
//   Stage 1 — URL change (nearly instant):
//     pushState fires → DOM mutates → our MutationObserver detects it.
//     We immediately show a loading skeleton (instant feedback to the user)
//     but do NOT try to read listing data yet — the router still has old data.
//
//   Stage 2 — Route complete (after network fetch):
//     Next.js fetches the new page's JSON, renders it, then emits
//     'routeChangeComplete'. page-bridge.js catches this and re-dispatches
//     it as a '__ze_route__' CustomEvent with fresh pageProps.
//     We receive it here and finally enrich the panel.
//
//   Fallback: if '__ze_route__' never arrives within 2 s (slow network,
//   bridge startup race), we fall back to a direct pull + parse.

let lastUrl  = location.href;
let navCount = 0; // monotonic — lets async callbacks self-cancel when superseded

const navObserver = new MutationObserver(() => {
  if (location.href === lastUrl) return;

  lastUrl = location.href;
  navCount++;
  const thisNav = navCount;

  if (!parser.isDetailPage()) {
    injector.cleanup();
    return;
  }

  // Always open the panel on any listing navigation so the user always sees
  // the updated data without having to click the toggle tab.
  injector.showLoading(true);

  // Stage 2: wire up the handler for when Next.js finishes loading.
  //
  // Two flags, two jobs:
  //   settled  — permanently done (valid data obtained OR gave up after all retries)
  //   retrying — retry loop already started (prevents launching a second one)
  //
  // Crucially, `settled` is NOT set when bridge data is stale/missing.  The
  // __ze_route__ listener stays active during the retry loop so that the
  // fetch-intercept push (which arrives after routeChangeComplete) can still
  // land and resolve the settlement successfully.
  let settled  = false;
  let retrying = false;

  async function settle(bridgeDetail) {
    if (navCount !== thisNav) return;

    // Fast path: bridge pushed valid, current-listing data.
    const bridgeListing = parser.extractFromBridgeDetail(bridgeDetail);
    if (bridgeListing) {
      if (settled) return;
      settled = true;
      window.removeEventListener('__ze_route__', onRoute);
      clearTimeout(fallback);
      console.log('[ZillowEnricher] Listing updated:', bridgeListing.address ?? bridgeListing.zpid);
      await enrich(bridgeListing);
      return;
    }

    // Bridge data was stale or missing (routeChangeComplete fired before the
    // /_next/data/ fetch completed).  Start the retry loop — but keep the
    // __ze_route__ listener active so the real fetch-intercept push can still
    // arrive and win the race.
    if (retrying) return;
    retrying = true;
    clearTimeout(fallback); // retry loop drives timing from here

    for (const delay of [150, 350, 700, 1500]) {
      if (navCount !== thisNav) return;
      await new Promise((r) => setTimeout(r, delay));
      if (navCount !== thisNav || settled) return; // superseded, or __ze_route__ beat us
      const listing = await parser.parse();
      if (listing) {
        if (settled) return;
        settled = true;
        window.removeEventListener('__ze_route__', onRoute);
        console.log('[ZillowEnricher] Listing updated:', listing.address ?? listing.zpid);
        await enrich(listing);
        return;
      }
    }

    // All retries exhausted and __ze_route__ never delivered valid data.
    if (!settled) {
      settled = true;
      window.removeEventListener('__ze_route__', onRoute);
      console.warn('[ZillowEnricher] Could not parse listing after navigation — skipping');
    }
  }

  const onRoute = (e) => settle(e.detail);
  window.addEventListener('__ze_route__', onRoute);

  // Fallback in case the bridge event never arrives
  const fallback = setTimeout(() => settle(null), 2000);
});

navObserver.observe(document, { subtree: true, childList: true });
