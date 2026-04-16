/**
 * MbtaClient — Boston MBTA transit stop finder.
 *
 * Returns the nearest stop per subway line, sorted by distance.
 * Which lines to include is controlled by the enabledLines setting.
 * Stop lists are fetched once and cached for 1 week.
 */
import {
  MBTA_STOPS_URL,
  STORAGE_KEY_MBTA_STOPS,
  TTL_MBTA_STOPS,
  DEFAULT_ENABLED_LINES,
} from '../../shared/constants.js';
import { haversineKm } from '../../shared/haversine.js';

// All supported MBTA subway lines. Visibility is controlled per-user via settings.
const MBTA_LINES = [
  { name: 'Green',  routes: ['Green-B', 'Green-C', 'Green-D', 'Green-E'] },
  { name: 'Red',    routes: ['Red'] },
  { name: 'Orange', routes: ['Orange'] },
  { name: 'Blue',   routes: ['Blue'] },
];

export class MbtaClient {
  /**
   * Returns the nearest stop for each enabled MBTA subway line, sorted by distance.
   * @param {number} lat
   * @param {number} lng
   * @param {string[]} [enabledLines] — which lines to include; defaults to all four
   * @returns {Promise<Array<{ line: string, stopName: string, distanceMi: number }>>}
   */
  async getNearestStopPerLine(lat, lng, enabledLines = DEFAULT_ENABLED_LINES) {
    const lineStops = await this._getStopsPerLine();

    return lineStops
      .filter(({ name }) => enabledLines.includes(name))
      .map(({ name, stops }) => {
        let nearest = null;
        let minDist = Infinity;
        for (const stop of stops) {
          const d = haversineKm(lat, lng, stop.lat, stop.lng);
          if (d < minDist) { minDist = d; nearest = stop; }
        }
        if (!nearest) return null;
        const distanceMi = parseFloat((minDist * 0.621371).toFixed(1));
        return { line: name, stopName: nearest.name, distanceMi };
      })
      .filter(Boolean)
      .sort((a, b) => a.distanceMi - b.distanceMi);
  }

  async _getStopsPerLine() {
    const cached = await chrome.storage.local.get(STORAGE_KEY_MBTA_STOPS);
    const entry = cached[STORAGE_KEY_MBTA_STOPS];
    if (entry && Date.now() - entry.cachedAt < TTL_MBTA_STOPS) {
      return entry.stops;
    }
    const stops = await this._fetchStopsPerLine();
    await chrome.storage.local.set({
      [STORAGE_KEY_MBTA_STOPS]: { stops, cachedAt: Date.now() },
    });
    return stops;
  }

  async _fetchStopsPerLine() {
    return Promise.all(
      MBTA_LINES.map(async ({ name, routes }) => {
        // Fetch stops for all branches in parallel, then deduplicate by name
        const arrays = await Promise.all(routes.map((r) => this._fetchStopsForRoute(r)));
        const seen = new Set();
        const stops = arrays.flat().filter((s) => {
          if (seen.has(s.name)) return false;
          seen.add(s.name);
          return true;
        });
        return { name, stops };
      })
    );
  }

  async _fetchStopsForRoute(routeId) {
    const params = new URLSearchParams({
      'filter[route]': routeId,
      'fields[stop]': 'name,latitude,longitude',
    });
    try {
      const res = await fetch(`${MBTA_STOPS_URL}?${params}`);
      if (!res.ok) return [];
      const json = await res.json();
      return json.data.map((s) => ({
        name: s.attributes.name,
        lat: s.attributes.latitude,
        lng: s.attributes.longitude,
      }));
    } catch {
      return [];
    }
  }
}
