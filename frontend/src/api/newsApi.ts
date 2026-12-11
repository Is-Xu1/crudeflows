import type {
  BoundingBox,
  CategoryBreakdown,
  FirmsLayerResponse,
  MaritimeLayerResponse,
  MaritimeStatusResponse,
  NewsCategory,
  NewsFeedResponse,
  NewsItem,
  OilGasLayerResponse,
  RegionSummaryResponse,
  WeatherLayerResponse,
} from '../types/news';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';
const STATIC_MODE = import.meta.env.VITE_STATIC_MODE === 'true';

let staticNewsCache: NewsFeedResponse | null = null;

async function loadStaticNews(forceBust = false): Promise<NewsFeedResponse> {
  if (staticNewsCache && !forceBust) return staticNewsCache;
  const suffix = forceBust ? `?t=${Date.now()}` : '';
  const response = await fetch(`/data/news.json${suffix}`, {
    cache: 'no-cache',
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch static news snapshot (${response.status})`);
  }
  staticNewsCache = (await response.json()) as NewsFeedResponse;
  return staticNewsCache;
}

function filterStaticNewsItems(
  items: NewsItem[],
  params?: {
    days?: number;
    category?: NewsCategory;
    search?: string;
    bounds?: BoundingBox;
    ids?: string[];
  },
): NewsItem[] {
  const cutoffMs = params?.days
    ? Date.now() - params.days * 24 * 60 * 60 * 1000
    : 0;
  const idSet = params?.ids && params.ids.length > 0 ? new Set(params.ids) : null;
  const q = params?.search?.trim().toLowerCase() ?? '';

  return items.filter((item) => {
    if (idSet && !idSet.has(item.id)) return false;
    if (cutoffMs && Date.parse(item.publishedAt) < cutoffMs) return false;
    if (params?.category && item.category !== params.category) return false;

    if (params?.bounds) {
      const { minLat, maxLat, minLon, maxLon } = params.bounds;
      const { lat, lon } = item.location;
      if (lat < minLat || lat > maxLat) return false;
      if (minLon <= maxLon) {
        if (lon < minLon || lon > maxLon) return false;
      } else {
        if (lon < minLon && lon > maxLon) return false;
      }
    }

    if (q) {
      const haystack = `${item.title} ${item.summary} ${item.sourceName} ${item.location.placeName} ${item.location.country}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export async function fetchRecentNews(params?: {
  days?: number;
  category?: NewsCategory;
  search?: string;
}): Promise<NewsFeedResponse> {
  if (STATIC_MODE) {
    const base = await loadStaticNews();
    const filtered = filterStaticNewsItems(base.items, params);
    return {
      days: params?.days ?? base.days,
      totalCount: filtered.length,
      dataMode: base.dataMode || 'static-snapshot',
      items: filtered,
    };
  }

  const qs = new URLSearchParams();
  if (params?.days) qs.set('days', String(params.days));
  if (params?.category) qs.set('category', params.category);
  if (params?.search) qs.set('search', params.search);

  const queryString = qs.toString();
  const url = `${API_BASE}/api/news${queryString ? `?${queryString}` : ''}`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch news (${response.status})`);
  }
  return response.json() as Promise<NewsFeedResponse>;
}

export async function fetchRegionSummary(params: {
  bounds?: BoundingBox;
  ids?: string[];
  days?: number;
  category?: NewsCategory;
  search?: string;
}): Promise<RegionSummaryResponse> {
  if (STATIC_MODE) {
    const base = await loadStaticNews();
    const filtered = filterStaticNewsItems(base.items, params).sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
    const themeCounts = new Map<NewsCategory, number>();
    const placeSet = new Set<string>();
    for (const it of filtered) {
      themeCounts.set(it.category, (themeCounts.get(it.category) ?? 0) + 1);
      if (it.location.placeName) placeSet.add(it.location.placeName);
    }
    const topThemes: CategoryBreakdown[] = [...themeCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, count]) => ({ category, count }));
    const places = [...placeSet].slice(0, 6);
    const summary =
      filtered.length === 0
        ? 'No reports recorded in this selection.'
        : `${filtered.length} report${filtered.length === 1 ? '' : 's'} across ${places.slice(0, 3).join(', ') || 'selected region'}. Top focus: ${topThemes[0]?.category ?? 'general'}.`;

    return {
      query: { days: params.days ?? 7, bounds: params.bounds },
      totalCount: filtered.length,
      generatedAt: new Date().toISOString(),
      summary,
      topThemes,
      places,
      items: filtered,
    };
  }

  const response = await fetch(`${API_BASE}/api/news/region-summary`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error(`Failed to summarize region (${response.status})`);
  }
  return response.json() as Promise<RegionSummaryResponse>;
}

export async function triggerFeedRefresh(): Promise<void> {
  if (STATIC_MODE) {
    await loadStaticNews(true);
    return;
  }

  const response = await fetch(`${API_BASE}/api/sources/refresh`, {
    method: 'POST',
  });
  if (!response.ok) {
    throw new Error(`Failed to refresh sources (${response.status})`);
  }
}

export async function fetchWeatherLayer(): Promise<WeatherLayerResponse> {
  const url = STATIC_MODE
    ? '/data/weather.json'
    : `${API_BASE}/api/layers/weather-alerts`;
  const response = await fetch(url, STATIC_MODE ? { cache: 'no-cache' } : undefined);
  if (!response.ok) {
    throw new Error(`Failed to load weather layer (${response.status})`);
  }
  return response.json() as Promise<WeatherLayerResponse>;
}

export async function fetchFirmsLayer(): Promise<FirmsLayerResponse> {
  const url = STATIC_MODE
    ? '/data/firms.json'
    : `${API_BASE}/api/layers/firms-fires`;
  const response = await fetch(url, STATIC_MODE ? { cache: 'no-cache' } : undefined);
  if (!response.ok) {
    throw new Error(`Failed to load FIRMS layer (${response.status})`);
  }
  return response.json() as Promise<FirmsLayerResponse>;
}

export async function fetchMaritimeLayer(): Promise<MaritimeLayerResponse> {
  if (STATIC_MODE) {
    const response = await fetch('/data/maritime.json', { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Failed to load maritime snapshot (${response.status})`);
    }
    const data = (await response.json()) as MaritimeLayerResponse;
    return { ...data, cached: true, loading: false };
  }

  const response = await fetch(`${API_BASE}/api/layers/maritime-events`);
  if (!response.ok) {
    throw new Error(`Failed to load maritime layer (${response.status})`);
  }
  return response.json() as Promise<MaritimeLayerResponse>;
}

export async function fetchMaritimeStatus(
  knownCount = 0,
): Promise<MaritimeStatusResponse> {
  if (STATIC_MODE) {
    return {
      loading: false,
      completedBoxes: 473,
      totalBoxes: 473,
      currentCorridor: '',
      shipsLoaded: 0,
      rateLimited: false,
      errorMessage: null,
      fetchedAt: null,
    };
  }

  const response = await fetch(
    `${API_BASE}/api/layers/maritime-events/status?knownCount=${knownCount}`,
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch maritime status (${response.status})`);
  }
  return response.json() as Promise<MaritimeStatusResponse>;
}

export async function fetchOilGasLayer(): Promise<OilGasLayerResponse> {
  const url = STATIC_MODE
    ? '/data/oil-gas.json'
    : `${API_BASE}/api/layers/oil-gas`;
  const response = await fetch(url, STATIC_MODE ? { cache: 'no-cache' } : undefined);
  if (!response.ok) {
    throw new Error(`Failed to load Oil & Gas layer (${response.status})`);
  }
  return response.json() as Promise<OilGasLayerResponse>;
}
