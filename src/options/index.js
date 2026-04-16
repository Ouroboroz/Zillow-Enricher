import { SettingsManager } from '../shared/SettingsManager.js';
import { STORAGE_KEY_CACHE_PREFIX } from '../shared/constants.js';

const manager = new SettingsManager();

// ── DOM refs ──────────────────────────────────────────────────────────────────
const locationList   = document.getElementById('locationList');
const addLocationBtn = document.getElementById('addLocation');
const googleApiKey   = document.getElementById('googleApiKey');
const lineCheckboxes = document.querySelectorAll('#lineToggles input[type="checkbox"]');
const storeTags      = document.getElementById('storeTags');
const newStoreInput  = document.getElementById('newStoreInput');
const addStoreBtn    = document.getElementById('addStoreBtn');
const saveBtn        = document.getElementById('saveBtn');
const clearBtn       = document.getElementById('clearBtn');
const statusEl       = document.getElementById('status');

// ── Location rows ─────────────────────────────────────────────────────────────
function createLocationRow(label = '', address = '') {
  const row = document.createElement('div');
  row.className = 'location-row';
  row.innerHTML = `
    <input name="label"   type="text" placeholder="Label (e.g. Work)" value="${label}" spellcheck="false" />
    <input name="address" type="text" placeholder="e.g. 1 Main St, Boston, MA" value="${address}" spellcheck="false" autocomplete="off" />
    <button class="remove-btn" title="Remove">×</button>
  `;
  row.querySelector('.remove-btn').addEventListener('click', () => row.remove());
  return row;
}

// ── Store tags ────────────────────────────────────────────────────────────────
function addStoreTag(name) {
  if (!name.trim()) return;
  const tag = document.createElement('span');
  tag.className = 'store-tag';
  tag.innerHTML = `${escHtml(name)} <button class="tag-remove" title="Remove">×</button>`;
  tag.querySelector('.tag-remove').addEventListener('click', () => tag.remove());
  storeTags.appendChild(tag);
}

function escHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getStoreList() {
  return Array.from(storeTags.querySelectorAll('.store-tag')).map((t) =>
    t.childNodes[0].textContent.trim()
  );
}

// ── Load settings ─────────────────────────────────────────────────────────────
manager.getSettings().then((settings) => {
  // Locations
  const locs = settings.locations ?? [];
  if (locs.length === 0) {
    locationList.appendChild(createLocationRow());
  } else {
    locs.forEach(({ label, address }) => locationList.appendChild(createLocationRow(label, address)));
  }

  // API key
  if (settings.googleApiKey) googleApiKey.value = settings.googleApiKey;

  // MBTA line toggles
  const enabled = settings.enabledLines ?? [];
  lineCheckboxes.forEach((cb) => { cb.checked = enabled.includes(cb.value); });

  // Highlighted stores
  (settings.highlightStores ?? []).forEach(addStoreTag);
});

// ── Add location ──────────────────────────────────────────────────────────────
addLocationBtn.addEventListener('click', () => locationList.appendChild(createLocationRow()));

// ── Add store tag ─────────────────────────────────────────────────────────────
function commitNewStore() {
  const v = newStoreInput.value.trim();
  if (!v) return;
  addStoreTag(v);
  newStoreInput.value = '';
  newStoreInput.focus();
}
addStoreBtn.addEventListener('click', commitNewStore);
newStoreInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') commitNewStore(); });

// ── Save ──────────────────────────────────────────────────────────────────────
saveBtn.addEventListener('click', async () => {
  const rows = locationList.querySelectorAll('.location-row');
  const locations = Array.from(rows)
    .map((row) => ({
      label:   row.querySelector('[name="label"]').value.trim(),
      address: row.querySelector('[name="address"]').value.trim(),
    }))
    .filter((loc) => loc.address);

  const enabledLines = Array.from(lineCheckboxes)
    .filter((cb) => cb.checked)
    .map((cb) => cb.value);

  const highlightStores = getStoreList();

  await manager.saveSettings({
    locations,
    googleApiKey: googleApiKey.value.trim(),
    enabledLines,
    highlightStores,
  });

  showStatus('Settings saved!', 'success');
});

// ── Clear cache ───────────────────────────────────────────────────────────────
clearBtn.addEventListener('click', async () => {
  const all = await chrome.storage.local.get(null);
  const cacheKeys = Object.keys(all).filter(
    (k) => k.startsWith(STORAGE_KEY_CACHE_PREFIX) || k.startsWith('ze_grocery_') || k === 'ze_mbta_stops'
  );
  if (cacheKeys.length === 0) { showStatus('Cache is already empty.', 'success'); return; }
  await chrome.storage.local.remove(cacheKeys);
  showStatus(`Cleared ${cacheKeys.length} cache ${cacheKeys.length === 1 ? 'entry' : 'entries'}.`, 'success');
});

// ── Status flash ──────────────────────────────────────────────────────────────
function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = type;
  setTimeout(() => { statusEl.textContent = ''; statusEl.className = ''; }, 3000);
}
