import * as THREE from 'three';
import type { BoundingBox } from '../types/news';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Converts geographic coordinates (lat, lon in degrees) to a 3D point on a sphere.
 * Uses Three.js right-handed Y-up coordinates matching standard equirectangular / spherical mapping:
 *  - +Y = North Pole (lat +90)
 *  - +Z = Prime Meridian (lon 0) -> wait: let's align with standard right-handed:
 *    x = R * cos(lat) * sin(lon)
 *    y = R * sin(lat)
 *    z = R * cos(lat) * cos(lon)
 *  This keeps East (+lon) to the right (+X) when looking at (lat=0, lon=0) from +Z!
 */
export function latLonToVector3(
  lat: number,
  lon: number,
  radius = 1,
  target = new THREE.Vector3(),
): THREE.Vector3 {
  const phi = lat * DEG2RAD;
  const theta = lon * DEG2RAD;
  const cosPhi = Math.cos(phi);

  target.set(
    radius * cosPhi * Math.sin(theta),
    radius * Math.sin(phi),
    radius * cosPhi * Math.cos(theta),
  );
  return target;
}

/**
 * Inverse of `latLonToVector3` for a point on/near the sphere.
 */
export function vector3ToLatLon(point: THREE.Vector3): {
  lat: number;
  lon: number;
} {
  const normalized = point.clone().normalize();
  const lat = Math.asin(THREE.MathUtils.clamp(normalized.y, -1, 1)) * RAD2DEG;
  const lon = Math.atan2(normalized.x, normalized.z) * RAD2DEG;
  return { lat, lon };
}

/**
 * Builds a BoundingBox from two corner lat/lon coordinates, choosing the shortest
 * longitudinal span so dragging across the antimeridian behaves naturally.
 */
export function buildBoundingBox(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number },
): BoundingBox {
  const minLat = Math.max(-89.5, Math.min(a.lat, b.lat));
  const maxLat = Math.min(89.5, Math.max(a.lat, b.lat));

  let lonDiff = b.lon - a.lon;
  if (lonDiff > 180) lonDiff -= 360;
  if (lonDiff < -180) lonDiff += 360;

  let minLon: number;
  let maxLon: number;

  if (lonDiff >= 0) {
    minLon = a.lon;
    maxLon = normalizeLon(a.lon + lonDiff);
  } else {
    minLon = normalizeLon(a.lon + lonDiff);
    maxLon = a.lon;
  }

  return { minLat, maxLat, minLon, maxLon };
}

export function normalizeLon(lon: number): number {
  let wrapped = ((lon + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180 && lon > 0) wrapped = 180;
  return wrapped;
}

export function isPointInBoundingBox(
  lat: number,
  lon: number,
  bounds: BoundingBox,
): boolean {
  if (lat < bounds.minLat || lat > bounds.maxLat) {
    return false;
  }
  if (bounds.minLon <= bounds.maxLon) {
    return lon >= bounds.minLon && lon <= bounds.maxLon;
  }
  return lon >= bounds.minLon || lon <= bounds.maxLon;
}

export function getLonSpan(bounds: BoundingBox): number {
  if (bounds.minLon <= bounds.maxLon) {
    return bounds.maxLon - bounds.minLon;
  }
  return 360 - bounds.minLon + bounds.maxLon;
}

export function formatBoundsLabel(bounds: BoundingBox): string {
  const fmtLat = (v: number) =>
    `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'N' : 'S'}`;
  const fmtLon = (v: number) =>
    `${Math.abs(v).toFixed(1)}°${v >= 0 ? 'E' : 'W'}`;
  return `${fmtLat(bounds.minLat)}–${fmtLat(bounds.maxLat)}, ${fmtLon(bounds.minLon)}–${fmtLon(bounds.maxLon)}`;
}

export function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - Date.parse(isoDate);
  if (Number.isNaN(diffMs) || diffMs < 0) return 'just now';
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `${mins}m ago`;
  }
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}
