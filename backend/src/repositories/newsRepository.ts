import type { NewsItem, NewsQueryParams } from '../types/news.js';

/**
 * Persistence contract for news items.
 * Swap InMemoryNewsRepository for Postgres/PostGIS or SQLite once scrapers are added.
 */
export interface NewsRepository {
  query(params: NewsQueryParams, cutoffDate: Date): Promise<NewsItem[]>;
  findById(id: string): Promise<NewsItem | null>;
  upsertMany(items: NewsItem[]): Promise<number>;
  pruneOlderThan(cutoffDate: Date): Promise<number>;
}
