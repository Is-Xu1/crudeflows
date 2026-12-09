import type { RawScrapedArticle, ScraperAdapter } from '../scraperContract.js';

interface UsgsQuakeFeature {
  id?: string;
  geometry?: {
    coordinates?: [number, number, number];
  };
  properties?: {
    mag?: number;
    place?: string;
    time?: number;
    url?: string;
    title?: string;
    tsunami?: number;
  };
}

interface UsgsGeoJsonResponse {
  features?: UsgsQuakeFeature[];
}

/**
 * Fetches M4.5+ global earthquakes from the last 7 days via USGS (zero API key).
 */
export class UsgsEarthquakeAdapter implements ScraperAdapter {
  readonly id = 'usgs-earthquakes-week';
  readonly name = 'USGS M4.5+ Earthquakes (7-Day GeoJSON)';
  readonly sourceType = 'api' as const;
  readonly status = 'active' as const;
  readonly pollIntervalMinutes = 15;

  async fetchRawArticles(): Promise<RawScrapedArticle[]> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(
        'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson',
        { signal: controller.signal },
      );
      clearTimeout(timer);

      if (!response.ok) {
        console.warn(`[USGS-EQ] HTTP ${response.status}`);
        return [];
      }

      const data = (await response.json()) as UsgsGeoJsonResponse;
      const results: RawScrapedArticle[] = [];

      for (const f of (data.features ?? []).slice(0, 40)) {
        const coords = f.geometry?.coordinates;
        const props = f.properties;
        if (!coords || coords.length < 2 || !props?.title) continue;

        const [lon, lat, depthKm] = coords;
        const mag = Number(props.mag ?? 4.5);
        const place = props.place ?? 'Offshore / Seismic Zone';

        results.push({
          externalId: f.id ? `usgs-eq-${f.id}` : undefined,
          title: props.title,
          bodyOrExcerpt: `Magnitude ${mag.toFixed(1)} earthquake at ${depthKm ? `${depthKm.toFixed(0)} km depth` : 'shallow depth'} near ${place}.${props.tsunami ? ' Tsunami alert flagged.' : ''}`,
          url: props.url ?? 'https://earthquake.usgs.gov/',
          sourceName: 'USGS Seismic',
          publishedAt: props.time
            ? new Date(props.time).toISOString()
            : new Date().toISOString(),
          locationHint: {
            lat: Number(lat.toFixed(4)),
            lon: Number(lon.toFixed(4)),
            placeName: place.slice(0, 48),
            country: 'Global',
            countryCode: 'GL',
          },
          categoryHint: 'climate',
          tags: ['earthquake', `m${Math.floor(mag)}`],
        });
      }

      return results;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[USGS-EQ] Fetch error: ${msg}`);
      return [];
    }
  }
}
