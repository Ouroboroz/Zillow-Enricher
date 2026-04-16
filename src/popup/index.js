import { SettingsManager } from '../shared/SettingsManager.js';
import { STORAGE_KEY_CACHE_PREFIX } from '../shared/constants.js';

const mgr        = new SettingsManager();
const configStatus = document.getElementById('configStatus');
const settingsBtn  = document.getElementById('settingsBtn');
const clearBtn     = document.getElementById('clearBtn');
const statusEl     = document.getElementById('status');

// Show current configuration status
mgr.getSettings().then((settings) => {
  const hasKey   = Boolean(settings.googleApiKey?.trim());
  const locCount = settings.locations?.filter((l) => l.address).length ?? 0;
  const lineCount = settings.enabledLines?.length ?? 0;

  configStatus.innerHTML = [
    hasKey
      ? '<span style="color:#1a8a3a">✓ API key configured</span>'
      : '<span style="color:#888">– No API key (commute times off)</span>',
    locCount > 0
      ? `<span style="color:#1a8a3a">✓ ${locCount} location${locCount > 1 ? 's' : ''}</span>`
      : '<span style="color:#888">– No locations set</span>',
    `<span style="color:#555">✓ ${lineCount} MBTA line${lineCount !== 1 ? 's' : ''} enabled</span>`,
  ].join('');
});

// Open the full settings options page
settingsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

// Clear all cached enrichment data
clearBtn.addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  const cacheKeys = Object.keys(all).filter(
    (k) => k.startsWith(STORAGE_KEY_CACHE_PREFIX) || k.startsWith('ze_grocery_') || k === 'ze_mbta_stops'
  );
  if (cacheKeys.length === 0) { showStatus('Cache already empty.'); return; }
  await chrome.storage.local.remove(cacheKeys);
  showStatus(`Cleared ${cacheKeys.length} ${cacheKeys.length === 1 ? 'entry' : 'entries'}.`);
});

function showStatus(message) {
  statusEl.textContent = message;
  statusEl.className = 'success';
  setTimeout(() => { statusEl.textContent = ''; statusEl.className = ''; }, 3000);
}
