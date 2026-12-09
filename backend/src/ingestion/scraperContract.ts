import type { NewsCategory } from '../types/news.js';

export type ScraperSourceType = 'rss' | 'api' | 'wire' | 'web';
export type ScraperAdapterStatus = 'planned' | 'disabled' | 'active';

export interface RawScrapedArticle {
  externalId?: string;
  title: string;
  bodyOrExcerpt: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  /** Optional explicit location extracted by the source; otherwise resolved by geocoder */
  locationHint?: {
    placeName?: string;
    region?: string;
    country?: string;
    countryCode?: string;
    lat?: number;
    lon?: number;
  };
  categoryHint?: NewsCategory;
  tags?: string[];
}

/**
 * Contract for future news scrapers/ingestors.
 * No scrapers are implemented yet — add concrete adapters under `src/ingestion/adapters/`
 * and register them in `ScraperRegistry`.
 */
export interface ScraperAdapter {
  readonly id: string;
  readonly name: string;
  readonly sourceType: ScraperSourceType;
  readonly status: ScraperAdapterStatus;
  readonly pollIntervalMinutes: number;
  fetchRawArticles(): Promise<RawScrapedArticle[]>;
}

export interface ScraperSourceDescriptor {
  id: string;
  name: string;
  sourceType: ScraperSourceType;
  status: ScraperAdapterStatus;
  pollIntervalMinutes: number;
}

export class ScraperRegistry {
  private readonly adapters: Map<string, ScraperAdapter> = new Map();

  register(adapter: ScraperAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  getAll(): ScraperAdapter[] {
    return Array.from(this.adapters.values());
  }

  describeAll(): ScraperSourceDescriptor[] {
    return this.getAll().map((adapter) => ({
      id: adapter.id,
      name: adapter.name,
      sourceType: adapter.sourceType,
      status: adapter.status,
      pollIntervalMinutes: adapter.pollIntervalMinutes,
    }));
  }
}
