import {
  GOOGLE_PLACES_NEARBY_URL,
  STORAGE_KEY_SETTINGS,
  GROCERY_COUNT,
  GROCERY_RADIUS_M,
} from '../../shared/constants.js';
import { haversineKm } from '../../shared/haversine.js';

export class GooglePlacesClient {
  async _getApiKey() {
    const result = await chrome.storage.sync.get(STORAGE_KEY_SETTINGS);
    return result[STORAGE_KEY_SETTINGS]?.googleApiKey ?? null;
  }

  /**
   * Returns the top N nearest grocery stores to (lat, lng).
   *
   * Uses the Places API (New) Nearby Search endpoint which returns results
   * sorted by distance when rankPreference is DISTANCE.
   *
   * @param {number} lat
   * @param {number} lng
   * @returns {Promise<Array<{ name: string, distanceMi: number }>>}
   */
  async getNearbyGroceries(lat, lng) {
    const apiKey = await this._getApiKey();
    if (!apiKey) throw new Error('Google Maps API key not configured');

    const body = {
      includedTypes: ['grocery_store', 'supermarket'],
      maxResultCount: GROCERY_COUNT,
      locationRestriction: {
        circle: {
          center: { latitude: lat, longitude: lng },
          radius: GROCERY_RADIUS_M,
        },
      },
      rankPreference: 'DISTANCE',
    };

    const res = await fetch(GOOGLE_PLACES_NEARBY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': 'places.displayName,places.location',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) throw new Error(`Places API HTTP ${res.status}`);

    const json = await res.json();
    const places = json.places ?? [];

    return places.slice(0, GROCERY_COUNT).map((p) => {
      const storeLat = p.location?.latitude ?? 0;
      const storeLng = p.location?.longitude ?? 0;
      const distKm = haversineKm(lat, lng, storeLat, storeLng);
      return {
        name: p.displayName?.text ?? 'Unknown',
        distanceMi: parseFloat((distKm * 0.621371).toFixed(1)),
      };
    });
  }
}

