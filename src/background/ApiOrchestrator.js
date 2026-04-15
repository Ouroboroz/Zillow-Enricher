import { CacheManager } from './CacheManager.js';
import { GoogleMapsClient } from './apis/GoogleMapsClient.js';
import { MbtaClient } from './apis/MbtaClient.js';
import { OverpassClient } from './apis/OverpassClient.js';

export class ApiOrchestrator {
  constructor({
    transitClient = new MbtaClient(),
    mapsClient = new GoogleMapsClient(),
    placesClient = new OverpassClient(),
    cacheManager = new CacheManager(),
  } = {}) {
    this.transitClient = transitClient;
    this.mapsClient = mapsClient;
    this.placesClient = placesClient;
    this.cache = cacheManager;
  }

  async enrich({ zpid, lat, lng }) {
    const cached = await this.cache.get(zpid);
    if (cached) {
      console.log(`[ZillowEnricher] Cache HIT for zpid=${zpid}`);
      return cached;
    }

    console.log(`[ZillowEnricher] Cache MISS for zpid=${zpid} — fetching APIs`);

    let groceriesFailed = false;
    const [commutes, nearestStops, groceries] = await Promise.all([
      this.mapsClient.getCommuteTimes(lat, lng),
      this.transitClient.getNearestStopPerLine(lat, lng),
      this.placesClient.getNearbyGroceries(lat, lng).catch((err) => {
        console.warn('[ZillowEnricher] Groceries failed:', err.message);
        groceriesFailed = true;
        return [];
      }),
    ]);

    const result = { commutes, nearestStops, groceries, groceriesFailed };

    // Only cache if groceries succeeded — failed results shouldn't be stored so
    // the reload button actually hits the API instead of returning cached empties.
    if (!groceriesFailed) {
      await this.cache.set(zpid, result);
    }

    return result;
  }
}
