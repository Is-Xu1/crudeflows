import type { RawScrapedArticle, ScraperAdapter } from '../scraperContract.js';

interface NwsGeoJsonFeature {
  id?: string;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  } | null;
  properties?: {
    id?: string;
    event?: string;
    severity?: string;
    headline?: string;
    description?: string;
    areaDesc?: string;
    sent?: string;
    effective?: string;
    '@id'?: string;
  };
}

interface NwsAlertsResponse {
  features?: NwsGeoJsonFeature[];
}

function computePolygonCentroid(coords: number[][]): { lat: number; lon: number } | null {
  if (coords.length === 0) return null;
  let sumLon = 0;
  let sumLat = 0;
  let count = 0;
  for (const pt of coords) {
    if (Array.isArray(pt) && pt.length >= 2) {
      sumLon += pt[0];
      sumLat += pt[1];
      count += 1;
    }
  }
  if (count === 0) return null;
  return {
    lat: Number((sumLat / count).toFixed(4)),
    lon: Number((sumLon / count).toFixed(4)),
  };
}

function extractGeometryCentroid(
  geometry?: NwsGeoJsonFeature['geometry'],
): { lat: number; lon: number } | null {
  if (!geometry || !geometry.coordinates) return null;
  if (geometry.type === 'Polygon') {
    const rings = geometry.coordinates as number[][][];
    return rings[0] ? computePolygonCentroid(rings[0]) : null;
  }
  if (geometry.type === 'MultiPolygon') {
    const polys = geometry.coordinates as number[][][][];
    return polys[0]?.[0] ? computePolygonCentroid(polys[0][0]) : null;
  }
  return null;
}

/**
 * Queries NOAA / National Weather Service active alerts (zero API key).
 * Captures severe/extreme weather events with polygon geometry as geolocated climate pings.
 */
export class NwsWeatherAdapter implements ScraperAdapter {
  readonly id = 'noaa-nws-alerts';
  readonly name = 'NOAA / National Weather Service Active Severe Alerts';
  readonly sourceType = 'api' as const;
  readonly status = 'active' as const;
  readonly pollIntervalMinutes = 15;

  async fetchRawArticles(): Promise<RawScrapedArticle[]> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(
        'https://api.weather.gov/alerts/active?status=actual&message_type=alert&severity=Extreme,Severe',
        {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'MonitoringTheSituation/0.1 (commodities-weather-layer)',
            Accept: 'application/geo+json',
          },
        },
      );
      clearTimeout(timer);

      if (!response.ok) {
        console.warn(`[NWS] HTTP ${response.status}`);
        return [];
      }

      const data = (await response.json()) as NwsAlertsResponse;
      const results: RawScrapedArticle[] = [];
      const seenEvents = new Set<string>();

      for (const feature of data.features ?? []) {
        const props = feature.properties;
        if (!props?.event) continue;

        const centroid = extractGeometryCentroid(feature.geometry);
        if (!centroid) continue;

        const areaLabel = props.areaDesc?.split(';')[0]?.trim() || 'United States';
        const dedupeKey = `${props.event}:${areaLabel}`;
        if (seenEvents.has(dedupeKey)) continue;
        seenEvents.add(dedupeKey);

        const title = props.headline?.trim() || `${props.event} — ${areaLabel}`;
        const rawDesc = (props.description ?? '').replace(/\s+/g, ' ').trim();
        const excerpt =
          rawDesc.length > 240 ? `${rawDesc.slice(0, 237)}…` : rawDesc;

        results.push({
          title,
          bodyOrExcerpt: excerpt || `NOAA/NWS ${props.severity ?? 'Severe'} alert for ${areaLabel}.`,
          url: props['@id'] ?? 'https://www.weather.gov/',
          sourceName: 'NOAA / NWS',
          publishedAt: props.sent ?? props.effective ?? new Date().toISOString(),
          locationHint: {
            lat: centroid.lat,
            lon: centroid.lon,
            placeName: areaLabel.slice(0, 42),
            country: 'United States',
            countryCode: 'US',
          },
          categoryHint: 'climate',
          tags: ['weather', props.event.toLowerCase()],
        });

        if (results.length >= 25) break;
      }

      return results;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[NWS] Fetch error: ${msg}`);
      return [];
    }
  }
}
