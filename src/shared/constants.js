// API endpoints
export const GOOGLE_DISTANCE_MATRIX_URL =
  'https://maps.googleapis.com/maps/api/distancematrix/json';

export const GOOGLE_PLACES_NEARBY_URL =
  'https://places.googleapis.com/v1/places:searchNearby';

export const MBTA_STOPS_URL =
  'https://api-v3.mbta.com/stops';

// TTLs (milliseconds)
export const TTL_LISTING = 24 * 60 * 60 * 1000;       // 24 hours
export const TTL_MBTA_STOPS = 7 * 24 * 60 * 60 * 1000; // 1 week

// chrome.storage keys
export const STORAGE_KEY_SETTINGS = 'ze_settings';
export const STORAGE_KEY_CACHE_PREFIX = 'ze_cache_';
export const STORAGE_KEY_MBTA_STOPS = 'ze_mbta_stops';
export const STORAGE_KEY_GROCERY_PREFIX = 'ze_grocery_';

// Transit logic thresholds
export const WALKING_THRESHOLD_MIN = 10; // show walking time only if transit ≤ this

// Walking speed used for haversine T-stop estimate
export const WALKING_SPEED_KMH = 5;

// Number of grocery stores to show
export const GROCERY_COUNT = 3;

// Grocery search radius (meters)
export const GROCERY_RADIUS_M = 2000;

// MBTA route types to include (subway lines only)
// 0 = Light Rail, 1 = Heavy Rail
export const MBTA_ROUTE_TYPES = [0, 1];

// Default MBTA lines shown in the panel (user can toggle in options)
export const DEFAULT_ENABLED_LINES = ['Green', 'Red', 'Orange', 'Blue'];

// Default highlighted grocery stores (shown first if within 1 mile)
// Matched case-insensitively as substrings against store names from OpenStreetMap
export const DEFAULT_HIGHLIGHT_STORES = [
  'Whole Foods',
  "Trader Joe's",
  'Market Basket',
  'Stop & Shop',
  '99 Asian',
  'H Mart',
];
