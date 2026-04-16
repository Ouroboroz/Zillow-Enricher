import { CacheManager } from './CacheManager.js';
import { GoogleMapsClient } from './apis/GoogleMapsClient.js';
import { MbtaClient } from './apis/MbtaClient.js';
import { OverpassClient } from './apis/OverpassClient.js';
import { SettingsManager } from '../shared/SettingsManager.js';

export class ApiOrchestrator {
  constructor({
    transitClient  = new MbtaClient(),
    mapsClient     = new GoogleMapsClient(),
    placesClient   = new OverpassClient(),
    cacheManager   = new CacheManager(),
    settingsManager = new SettingsManager(),
  } = {}) {
    this.transitClient   = transitClient;
    this.mapsClient      = mapsClient;
    this.placesClient    = placesClient;
    this.cache           = cacheManager;
    this.settingsManager = settingsManager;
  }

  async enrichTransit({ zpid, lat, lng }) {
    const cached = await this.cache.get(zpid, 'transit');
    if (cached) {
      console.log(`[ZillowEnricher] Cache HIT transit zpid=${zpid}`);
      return cached;
    }

    console.log(`[ZillowEnricher] Cache MISS transit zpid=${zpid} — fetching`);
    const { enabledLines } = await this.settingsManager.getSettings();
    const [commutes, nearestStops] = await Promise.all([
      this.mapsClient.getCommuteTimes(lat, lng),
      this.transitClient.getNearestStopPerLine(lat, lng, enabledLines),
    ]);

    const result = { commutes, nearestStops };
    await this.cache.set(zpid, 'transit', result);
    return result;
  }

  async enrichGroceries({ zpid, lat, lng }) {
    const cached = await this.cache.get(zpid, 'groceries');
    if (cached) {
      console.log(`[ZillowEnricher] Cache HIT groceries zpid=${zpid}`);
      return cached;
    }

    console.log(`[ZillowEnricher] Cache MISS groceries zpid=${zpid} — fetching`);
    const { highlightStores } = await this.settingsManager.getSettings();

    let groceriesFailed = false;
    const groceries = await this.placesClient
      .getNearbyGroceries(lat, lng, highlightStores)
      .catch((err) => {
        console.warn('[ZillowEnricher] Groceries failed:', err.message);
        groceriesFailed = true;
        return [];
      });

    const result = { groceries, groceriesFailed };
    // Don't cache failures — retry should hit the API again.
    if (!groceriesFailed) {
      await this.cache.set(zpid, 'groceries', result);
    }
    return result;
  }
}
