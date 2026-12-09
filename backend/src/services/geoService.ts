import type { BoundingBox, RadiusFilter } from '../types/news.js';

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Checks whether (lat, lon) lies inside a geographic bounding box.
 * Supports boxes crossing the antimeridian (minLon > maxLon).
 */
export function isPointInBoundingBox(
  lat: number,
  lon: number,
  bounds: BoundingBox,
): boolean {
  const minLat = Math.min(bounds.minLat, bounds.maxLat);
  const maxLat = Math.max(bounds.minLat, bounds.maxLat);

  if (lat < minLat || lat > maxLat) {
    return false;
  }

  if (bounds.minLon <= bounds.maxLon) {
    return lon >= bounds.minLon && lon <= bounds.maxLon;
  }

  // Antimeridian wrap-around: e.g. 170°E to -170°W
  return lon >= bounds.minLon || lon <= bounds.maxLon;
}

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export function isPointInRadius(
  lat: number,
  lon: number,
  filter: RadiusFilter,
): boolean {
  return haversineDistanceKm(lat, lon, filter.lat, filter.lon) <= filter.radiusKm;
}
