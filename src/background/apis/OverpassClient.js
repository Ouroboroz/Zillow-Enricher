import { haversineKm } from '../../shared/haversine.js';
import {
  GROCERY_COUNT,
  GROCERY_RADIUS_M,
  STORAGE_KEY_GROCERY_PREFIX,
  TTL_LISTING,
} from '../../shared/constants.js';

const OVERPASS_SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const GROCERY_SHOP_TYPES = ['supermarket', 'grocery', 'greengrocer', 'food'];

const HIGHLIGHT_STORES = [
  'whole foods',
  "trader joe's",
  'trader joes',
  'market basket',
  'stop & shop',
  'stop and shop',
  '99 asian',
  'h mart',
  'hmart',
];
const HIGHLIGHT_RADIUS_MI = 1.0;

// If fewer than GROCERY_COUNT results, expand and retry
const RADIUS_STEPS = [GROCERY_RADIUS_M, GROCERY_RADIUS_M * 2, GROCERY_RADIUS_M * 3];

export class OverpassClient {
  /**
   * Returns nearby grocery stores.
   * - Highlighted stores (Whole Foods, Trader Joe's, H Mart, etc.) within 1 mile always
   *   appear first, sorted by distance.
   * - Followed by up to GROCERY_COUNT nearest non-highlighted stores.
   *
   * Cache is keyed by ~1km grid cell so nearby listings share one Overpass fetch.
   * Raw store coordinates are cached; distance is always recomputed per listing.
   */
  async getNearbyGroceries(lat, lng) {
    const allStores = await this._getAllStores(lat, lng);
    return this._filter(allStores, lat, lng);
  }

  // ── private ────────────────────────────────────────────────

  /** Gets all raw stores (from cache or API), storing raw coords for reuse. */
  async _getAllStores(lat, lng) {
    const key = this._cacheKey(lat, lng);
    const cached = await chrome.storage.local.get(key);
    const entry = cached[key];

    if (entry && Date.now() - entry.cachedAt < TTL_LISTING) {
      console.log(`[ZillowEnricher] Grocery cache HIT for ${key}`);
      return entry.stores;
    }

    const stores = await this._fetchWithExpansion(lat, lng);
    await chrome.storage.local.set({ [key]: { stores, cachedAt: Date.now() } });
    return stores;
  }

  /**
   * Applies distance, highlight flag, and ordering — always called whether
   * data came from cache or a fresh fetch.
   *
   * Order: starred stores (by distance) → nearest non-starred (up to GROCERY_COUNT)
   */
  _filter(stores, lat, lng) {
    const withDist = stores
      .map((s) => ({
        name: s.name,
        lat: s.lat,
        lng: s.lng,
        distanceMi: parseFloat((haversineKm(lat, lng, s.lat, s.lng) * 0.621371).toFixed(1)),
        highlight: this._isHighlight(s.name),
      }))
      .sort((a, b) => a.distanceMi - b.distanceMi);

    const highlighted = withDist.filter(
      (s) => s.highlight && s.distanceMi <= HIGHLIGHT_RADIUS_MI
    );
    const highlightedNames = new Set(highlighted.map((s) => s.name));

    const regular = withDist
      .filter((s) => !s.highlight && !highlightedNames.has(s.name))
      .slice(0, GROCERY_COUNT);

    return [...highlighted, ...regular];
  }

  async _fetchWithExpansion(lat, lng) {
    for (const radius of RADIUS_STEPS) {
      const results = await this._fetchFromOverpass(lat, lng, radius);
      if (results.length >= GROCERY_COUNT) return results;
      console.log(`[ZillowEnricher] Only ${results.length} stores within ${radius}m, expanding...`);
    }
    return this._fetchFromOverpass(lat, lng, RADIUS_STEPS[RADIUS_STEPS.length - 1]);
  }

  async _fetchFromOverpass(lat, lng, radius) {
    const shopFilter = GROCERY_SHOP_TYPES.join('|');
    const query = `
      [out:json][timeout:10];
      (
        node["shop"~"${shopFilter}"](around:${radius},${lat},${lng});
        way["shop"~"${shopFilter}"](around:${radius},${lat},${lng});
      );
      out center;
    `;

    let res;
    for (const server of OVERPASS_SERVERS) {
      res = await fetch(server, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (res.ok) break;
      console.warn(`[ZillowEnricher] Overpass ${server} returned ${res.status}, trying next...`);
    }

    if (!res.ok) throw new Error(`Overpass API HTTP ${res.status}`);

    const json = await res.json();
    const seen = new Set();
    return (json.elements ?? [])
      .map((el) => {
        const storeLat = el.lat ?? el.center?.lat;
        const storeLng = el.lon ?? el.center?.lon;
        const name = el.tags?.name;
        if (!storeLat || !storeLng || !name || seen.has(name)) return null;
        seen.add(name);
        return { name, lat: storeLat, lng: storeLng };
      })
      .filter(Boolean);
  }

  _isHighlight(name) {
    const lower = name.toLowerCase();
    return HIGHLIGHT_STORES.some((h) => lower.includes(h));
  }

  _cacheKey(lat, lng) {
    return `${STORAGE_KEY_GROCERY_PREFIX}${lat.toFixed(2)}_${lng.toFixed(2)}`;
  }
}
