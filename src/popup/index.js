import { SettingsManager } from './SettingsManager.js';
import { STORAGE_KEY_CACHE_PREFIX } from '../shared/constants.js';

const manager = new SettingsManager();
const locationList = document.getElementById('locationList');
const addLocationBtn = document.getElementById('addLocation');
const googleApiKeyInput = document.getElementById('googleApiKey');
const saveBtn = document.getElementById('saveBtn');
const clearBtn = document.getElementById('clearBtn');
const statusEl = document.getElementById('status');

function createLocationRow(label = '', address = '') {
  const row = document.createElement('div');
  row.className = 'location-row';
  row.innerHTML = `
    <input name="label" type="text" placeholder="Label" value="${label}" spellcheck="false" />
    <input name="address" type="text" placeholder="e.g. 1 Main St, Boston, MA" value="${address}" spellcheck="false" autocomplete="off" />
    <button class="remove-btn" title="Remove">×</button>
  `;
  row.querySelector('.remove-btn').addEventListener('click', () => row.remove());
  return row;
}

function renderStatus(settings) {
  const hasKey = Boolean(settings.googleApiKey?.trim());
  const locCount = settings.locations?.filter(l => l.address).length ?? 0;
  const configStatus = document.getElementById('configStatus');
  configStatus.innerHTML = [
    hasKey
      ? '<span style="color:#1a8a3a">✓ API key configured</span>'
      : '<span style="color:#cc2200">✗ No API key — commute times disabled</span>',
    locCount > 0
      ? `<span style="color:#1a8a3a">✓ ${locCount} location${locCount > 1 ? 's' : ''} configured</span>`
      : '<span style="color:#cc2200">✗ No locations — commute times disabled</span>',
  ].join('');
}

// Load saved settings
manager.getSettings().then((settings) => {
  const locations = settings.locations ?? [];
  if (locations.length === 0) {
    locationList.appendChild(createLocationRow());
  } else {
    locations.forEach(({ label, address }) =>
      locationList.appendChild(createLocationRow(label, address))
    );
  }
  if (settings.googleApiKey) googleApiKeyInput.value = settings.googleApiKey;
  renderStatus(settings);
});

addLocationBtn.addEventListener('click', () => {
  locationList.appendChild(createLocationRow());
});

saveBtn.addEventListener('click', async () => {
  const rows = locationList.querySelectorAll('.location-row');
  const locations = Array.from(rows)
    .map((row) => ({
      label: row.querySelector('[name="label"]').value.trim(),
      address: row.querySelector('[name="address"]').value.trim(),
    }))
    .filter((loc) => loc.address); // keep rows with an address (label optional)

  const googleApiKey = googleApiKeyInput.value.trim();

  await manager.saveSettings({ locations, googleApiKey });
  renderStatus({ locations, googleApiKey });
  showStatus('Settings saved!', 'success');
});

clearBtn.addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  const cacheKeys = Object.keys(all).filter(
    (k) => k.startsWith(STORAGE_KEY_CACHE_PREFIX) || k.startsWith('ze_grocery_') || k === 'ze_mbta_stops'
  );
  if (cacheKeys.length === 0) { showStatus('Cache is already empty.', 'success'); return; }
  await chrome.storage.local.remove(cacheKeys);
  showStatus(`Cleared ${cacheKeys.length} cache entry/entries.`, 'success');
});

function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = type;
  setTimeout(() => { statusEl.textContent = ''; statusEl.className = ''; }, 3000);
}
