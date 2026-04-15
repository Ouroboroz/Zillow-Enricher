import {
  GOOGLE_DISTANCE_MATRIX_URL,
  STORAGE_KEY_SETTINGS,
  WALKING_THRESHOLD_MIN,
} from '../../shared/constants.js';

export class GoogleMapsClient {
  async _getApiKey() {
    const result = await chrome.storage.sync.get(STORAGE_KEY_SETTINGS);
    return result[STORAGE_KEY_SETTINGS]?.googleApiKey?.trim() ?? null;
  }

  async _getLocations() {
    const result = await chrome.storage.sync.get(STORAGE_KEY_SETTINGS);
    return result[STORAGE_KEY_SETTINGS]?.locations ?? [];
  }

  /**
   * Returns commute times from (lat, lng) to all configured locations.
   * Skips gracefully if no API key or no locations are set.
   *
   * @param {number} lat
   * @param {number} lng
   * @returns {Promise<Array<{ label: string, transit: number, walking: number|null }>>}
   */
  async getCommuteTimes(lat, lng) {
    const [apiKey, locations] = await Promise.all([
      this._getApiKey(),
      this._getLocations(),
    ]);

    if (!apiKey || locations.length === 0) return [];

    // Fetch transit times for all locations in one batch (1 origin → N destinations)
    const destinations = locations.map((l) => encodeURIComponent(l.address)).join('|');
    const transitTimes = await this._fetchDurations(lat, lng, destinations, 'transit', apiKey);

    // For locations where transit ≤ threshold, also fetch walking time
    const results = await Promise.all(
      transitTimes.map(async (transitMin, i) => {
        let walkingMin = null;
        if (transitMin !== null && transitMin <= WALKING_THRESHOLD_MIN) {
          const dest = encodeURIComponent(locations[i].address);
          const [wMin] = await this._fetchDurations(lat, lng, dest, 'walking', apiKey);
          walkingMin = wMin;
        }
        return {
          label: locations[i].label || locations[i].address,
          transit: transitMin,
          walking: walkingMin,
        };
      })
    );

    return results;
  }

  async _fetchDurations(lat, lng, destinations, mode, apiKey) {
    const params = new URLSearchParams({
      origins: `${lat},${lng}`,
      destinations,
      mode,
      key: apiKey,
    });

    const res = await fetch(`${GOOGLE_DISTANCE_MATRIX_URL}?${params}`);
    if (!res.ok) throw new Error(`Distance Matrix HTTP ${res.status}`);

    const json = await res.json();
    return (json?.rows?.[0]?.elements ?? []).map((el) =>
      el?.status === 'OK' ? Math.round(el.duration.value / 60) : null
    );
  }
}
