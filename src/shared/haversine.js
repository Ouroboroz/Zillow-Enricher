/**
 * Calculates the straight-line distance between two lat/lng points in kilometers.
 * Used to estimate walk time to the nearest MBTA stop without an extra API call.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371; // Earth's radius in km
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Estimates walking minutes from a straight-line distance in km.
 * Assumes 5 km/h walking speed.
 */
export function walkingMinutes(distanceKm, speedKmh = 5) {
  return Math.round((distanceKm / speedKmh) * 60);
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}
