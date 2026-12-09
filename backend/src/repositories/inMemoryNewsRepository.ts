import { isPointInBoundingBox, isPointInRadius } from '../services/geoService.js';
import type { NewsItem, NewsQueryParams } from '../types/news.js';
import type { NewsRepository } from './newsRepository.js';

export class InMemoryNewsRepository implements NewsRepository {
  private items: Map<string, NewsItem> = new Map();

  constructor(initialItems: NewsItem[] = []) {
    for (const item of initialItems) {
      this.items.set(item.id, item);
    }
  }

  async query(params: NewsQueryParams, cutoffDate: Date): Promise<NewsItem[]> {
    const cutoffMs = cutoffDate.getTime();
    const normalizedSearch = params.search?.trim().toLowerCase();

    const idSet = params.ids ? new Set(params.ids) : null;

    const filtered: NewsItem[] = [];
    for (const item of this.items.values()) {
      if (idSet && !idSet.has(item.id)) {
        continue;
      }

      const publishedMs = Date.parse(item.publishedAt);
      if (Number.isNaN(publishedMs) || publishedMs < cutoffMs) {
        continue;
      }

      if (params.category && item.category !== params.category) {
        continue;
      }

      if (
        params.bounds &&
        !isPointInBoundingBox(item.location.lat, item.location.lon, params.bounds)
      ) {
        continue;
      }

      if (
        params.center &&
        !isPointInRadius(item.location.lat, item.location.lon, params.center)
      ) {
        continue;
      }

      if (normalizedSearch) {
        const haystack = [
          item.title,
          item.summary,
          item.sourceName,
          item.location.placeName,
          item.location.region ?? '',
          item.location.country,
          ...item.tags,
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(normalizedSearch)) {
          continue;
        }
      }

      filtered.push(item);
    }

    filtered.sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
    return filtered;
  }

  async findById(id: string): Promise<NewsItem | null> {
    return this.items.get(id) ?? null;
  }

  async upsertMany(items: NewsItem[]): Promise<number> {
    let count = 0;
    for (const item of items) {
      this.items.set(item.id, item);
      count += 1;
    }
    return count;
  }

  async pruneOlderThan(cutoffDate: Date): Promise<number> {
    const cutoffMs = cutoffDate.getTime();
    let removed = 0;
    for (const [id, item] of this.items.entries()) {
      const publishedMs = Date.parse(item.publishedAt);
      if (Number.isNaN(publishedMs) || publishedMs < cutoffMs) {
        this.items.delete(id);
        removed += 1;
      }
    }
    return removed;
  }
}
