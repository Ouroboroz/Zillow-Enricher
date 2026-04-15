import { ZillowPageParser } from './ZillowPageParser.js';
import { PanelInjector } from './PanelInjector.js';
import { MSG } from '../shared/messaging.js';

const parser = new ZillowPageParser();
const injector = new PanelInjector();

function isContextInvalidated(err) {
  return err?.message?.includes('Extension context invalidated');
}

async function sendMsg(type, payload) {
  try {
    return await chrome.runtime.sendMessage({ type, payload });
  } catch (err) {
    if (isContextInvalidated(err)) {
      // Extension was reloaded — tear down cleanly and stop everything
      injector.cleanup();
      navObserver.disconnect();
      return null;
    }
    throw err;
  }
}

async function enrich(listing) {
  const response = await sendMsg(MSG.ENRICH_LISTING, {
    zpid: listing.zpid, lat: listing.lat, lng: listing.lng,
  });
  if (response === null) return; // context invalidated, already cleaned up

  if (!response) {
    injector.showError('Enrichment failed — check extension settings.');
    return;
  }
  if (!response.ok) {
    const msg = response.error?.includes('not configured')
      ? 'Open the extension popup to configure settings.'
      : `Error: ${response.error}`;
    injector.showError(msg);
    return;
  }

  injector.inject(response.data);

  if (response.data.groceriesFailed) {
    document.getElementById('ze-reload-groceries')?.addEventListener('click', async () => {
      injector.showLoading();
      await sendMsg(MSG.INVALIDATE_LISTING, { zpid: listing.zpid });
      await enrich(listing);
    });
  }
}

async function run() {
  if (!parser.isDetailPage()) return;

  const listing = parser.parse();
  if (!listing) {
    console.warn('[ZillowEnricher] Could not parse listing data — skipping');
    return;
  }

  console.log('[ZillowEnricher] Listing found:', listing.address ?? listing.zpid);
  injector.showLoading();
  await enrich(listing);
}

run();

// Re-run on Zillow SPA navigation
let lastUrl = location.href;
const navObserver = new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    injector.cleanup();
    run();
  }
});
navObserver.observe(document, { subtree: true, childList: true });
