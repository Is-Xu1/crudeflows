export type NewsCategory =
  | 'geopolitics'
  | 'economy'
  | 'commodities'
  | 'conflict'
  | 'climate'
  | 'technology'
  | 'society'
  | 'health';

export interface GeoLocation {
  lat: number;
  lon: number;
  placeName: string;
  region?: string;
  country: string;
  countryCode: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  location: GeoLocation;
  category: NewsCategory;
  /** 1 (routine) to 5 (major global significance) */
  importance: 1 | 2 | 3 | 4 | 5;
  tags: string[];
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface RadiusFilter {
  lat: number;
  lon: number;
  radiusKm: number;
}

export interface NewsQueryParams {
  ids?: string[];
  bounds?: BoundingBox;
  center?: RadiusFilter;
  days?: number;
  category?: NewsCategory;
  search?: string;
}

export interface CategoryBreakdown {
  category: NewsCategory;
  count: number;
}

export interface RegionSummaryResponse {
  query: {
    days: number;
    bounds?: BoundingBox;
    center?: RadiusFilter;
  };
  totalCount: number;
  generatedAt: string;
  summary: string;
  topThemes: CategoryBreakdown[];
  places: string[];
  items: NewsItem[];
}
