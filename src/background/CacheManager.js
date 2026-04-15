import {
  STORAGE_KEY_CACHE_PREFIX,
  TTL_LISTING,
} from '../shared/constants.js';

export class CacheManager {
  /**
   * Retrieves cached enrichment data for a listing.
   * Returns null if the entry is missing or has expired.
   * @param {string} zpid
   * @returns {Promise<object|null>}
   */
  async get(zpid) {
    const key = this._key(zpid);
    const result = await chrome.storage.local.get(key);
    const entry = result[key];
    if (!entry) return null;
    if (Date.now() - entry.cachedAt > TTL_LISTING) {
      await chrome.storage.local.remove(key);
      return null;
    }
    return entry.data;
  }

  /**
   * Stores enrichment data for a listing with the current timestamp.
   * @param {string} zpid
   * @param {object} data
   */
  async set(zpid, data) {
    const key = this._key(zpid);
    await chrome.storage.local.set({
      [key]: { data, cachedAt: Date.now() },
    });
  }

  /**
   * Forcefully removes a cached entry (e.g. for manual cache busting).
   * @param {string} zpid
   */
  async invalidate(zpid) {
    await chrome.storage.local.remove(this._key(zpid));
  }

  /**
   * Removes all expired listing cache entries.
   * Should be called on service worker startup to avoid accumulating stale data.
   */
  async prune() {
    const allItems = await chrome.storage.local.get(null);
    const expiredKeys = [];
    const now = Date.now();

    for (const [key, value] of Object.entries(allItems)) {
      if (!key.startsWith(STORAGE_KEY_CACHE_PREFIX)) continue;
      if (value?.cachedAt && now - value.cachedAt > TTL_LISTING) {
        expiredKeys.push(key);
      }
    }

    if (expiredKeys.length > 0) {
      await chrome.storage.local.remove(expiredKeys);
      console.log(`[ZillowEnricher] Pruned ${expiredKeys.length} stale cache entries`);
    }
  }

  _key(zpid) {
    return `${STORAGE_KEY_CACHE_PREFIX}${zpid}`;
  }
}
