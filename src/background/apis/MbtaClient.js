/**
 * MbtaClient — Boston MBTA transit stop finder.
 *
 * Returns the nearest stop per subway line, sorted by walk time.
 * Stop lists are fetched once and cached for 1 week.
 */
import {
  MBTA_STOPS_URL,
  STORAGE_KEY_MBTA_STOPS,
  TTL_MBTA_STOPS,
} from '../../shared/constants.js';
import { haversineKm, walkingMinutes } from '../../shared/haversine.js';

// MBTA subway lines. Each entry maps a display name to its route IDs.
const MBTA_LINES = [
  { name: 'Green',  routes: ['Green-B', 'Green-C', 'Green-D', 'Green-E'] },
  { name: 'Red',    routes: ['Red'] },
  { name: 'Orange', routes: ['Orange'] },
  { name: 'Blue',   routes: ['Blue'] },
];

export class MbtaClient {
  /**
   * Returns the nearest stop for each MBTA subway line, sorted by walk time.
   * @param {number} lat
   * @param {number} lng
   * @returns {Promise<Array<{ line: string, stopName: string, walkMinutes: number }>>}
   */
  async getNearestStopPerLine(lat, lng) {
    const lineStops = await this._getStopsPerLine();

    return lineStops
      .map(({ name, stops }) => {
        let nearest = null;
        let minDist = Infinity;
        for (const stop of stops) {
          const d = haversineKm(lat, lng, stop.lat, stop.lng);
          if (d < minDist) { minDist = d; nearest = stop; }
        }
        if (!nearest) return null;
        return { line: name, stopName: nearest.name, walkMinutes: walkingMinutes(minDist) };
      })
      .filter(Boolean)
      .sort((a, b) => a.walkMinutes - b.walkMinutes);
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
