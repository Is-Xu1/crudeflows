import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { isPointInBoundingBox, isPointInRadius } from '../services/geoService.js';
import type { NewsCategory, NewsItem, NewsQueryParams } from '../types/news.js';
import type { NewsRepository } from './newsRepository.js';

interface NewsRow {
  id: string;
  title: string;
  summary: string;
  url: string;
  source_name: string;
  published_at: string;
  published_ms: number;
  lat: number;
  lon: number;
  place_name: string;
  region: string | null;
  country: string;
  country_code: string;
  category: string;
  importance: number;
  tags_json: string;
}

function rowToNewsItem(row: NewsRow): NewsItem {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags_json) as string[];
  } catch {
    tags = [];
  }

  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    url: row.url,
    sourceName: row.source_name,
    publishedAt: row.published_at,
    location: {
      lat: row.lat,
      lon: row.lon,
      placeName: row.place_name,
      region: row.region ?? undefined,
      country: row.country,
      countryCode: row.country_code,
    },
    category: row.category as NewsCategory,
    importance: Math.min(5, Math.max(1, row.importance)) as 1 | 2 | 3 | 4 | 5,
    tags,
  };
}

export class SqliteNewsRepository implements NewsRepository {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS news_items (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        source_name TEXT NOT NULL,
        published_at TEXT NOT NULL,
        published_ms INTEGER NOT NULL,
        lat REAL NOT NULL,
        lon REAL NOT NULL,
        place_name TEXT NOT NULL,
        region TEXT,
        country TEXT NOT NULL,
        country_code TEXT NOT NULL,
        category TEXT NOT NULL,
        importance INTEGER NOT NULL,
        tags_json TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_news_published_ms
        ON news_items(published_ms DESC);
      CREATE INDEX IF NOT EXISTS idx_news_lat_lon
        ON news_items(lat, lon);
      CREATE INDEX IF NOT EXISTS idx_news_category
        ON news_items(category);
    `);
  }

  async query(params: NewsQueryParams, cutoffDate: Date): Promise<NewsItem[]> {
    const cutoffMs = cutoffDate.getTime();
    const conditions: string[] = ['published_ms >= ?'];
    const bindings: Array<string | number> = [cutoffMs];

    if (params.ids) {
      if (params.ids.length === 0) return [];
      const placeholders = params.ids.map(() => '?').join(', ');
      conditions.push(`id IN (${placeholders})`);
      bindings.push(...params.ids);
    }

    if (params.category) {
      conditions.push('category = ?');
      bindings.push(params.category);
    }

    if (params.bounds) {
      const minLat = Math.min(params.bounds.minLat, params.bounds.maxLat);
      const maxLat = Math.max(params.bounds.minLat, params.bounds.maxLat);
      conditions.push('lat >= ? AND lat <= ?');
      bindings.push(minLat, maxLat);

      if (params.bounds.minLon <= params.bounds.maxLon) {
        conditions.push('lon >= ? AND lon <= ?');
        bindings.push(params.bounds.minLon, params.bounds.maxLon);
      } else {
        conditions.push('(lon >= ? OR lon <= ?)');
        bindings.push(params.bounds.minLon, params.bounds.maxLon);
      }
    }

    const sql = `
      SELECT * FROM news_items
      WHERE ${conditions.join(' AND ')}
      ORDER BY published_ms DESC
      LIMIT 600
    `;

    const stmt = this.db.prepare(sql);
    const rows = stmt.all(...bindings) as unknown as NewsRow[];
    const normalizedSearch = params.search?.trim().toLowerCase();

    const items: NewsItem[] = [];
    for (const row of rows) {
      const item = rowToNewsItem(row);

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

      items.push(item);
    }

    return items;
  }

  async findById(id: string): Promise<NewsItem | null> {
    const stmt = this.db.prepare('SELECT * FROM news_items WHERE id = ? LIMIT 1');
    const row = stmt.get(id) as unknown as NewsRow | undefined;
    return row ? rowToNewsItem(row) : null;
  }

  async upsertMany(items: NewsItem[]): Promise<number> {
    if (items.length === 0) return 0;

    const stmt = this.db.prepare(`
      INSERT INTO news_items (
        id, title, summary, url, source_name, published_at, published_ms,
        lat, lon, place_name, region, country, country_code,
        category, importance, tags_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(url) DO UPDATE SET
        title = excluded.title,
        summary = excluded.summary,
        source_name = excluded.source_name,
        published_at = excluded.published_at,
        published_ms = excluded.published_ms,
        lat = excluded.lat,
        lon = excluded.lon,
        place_name = excluded.place_name,
        region = excluded.region,
        country = excluded.country,
        country_code = excluded.country_code,
        category = excluded.category,
        importance = excluded.importance,
        tags_json = excluded.tags_json
    `);

    let count = 0;
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      for (const item of items) {
        const publishedMs = Date.parse(item.publishedAt);
        if (Number.isNaN(publishedMs)) continue;

        stmt.run(
          item.id,
          item.title,
          item.summary,
          item.url,
          item.sourceName,
          item.publishedAt,
          publishedMs,
          item.location.lat,
          item.location.lon,
          item.location.placeName,
          item.location.region ?? null,
          item.location.country,
          item.location.countryCode,
          item.category,
          item.importance,
          JSON.stringify(item.tags),
        );
        count += 1;
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return count;
  }

  async pruneOlderThan(cutoffDate: Date): Promise<number> {
    const stmt = this.db.prepare('DELETE FROM news_items WHERE published_ms < ?');
    const result = stmt.run(cutoffDate.getTime());
    return Number(result.changes ?? 0);
  }

  countWithinWindow(cutoffDate: Date): number {
    const stmt = this.db.prepare(
      'SELECT COUNT(*) as total FROM news_items WHERE published_ms >= ?',
    );
    const row = stmt.get(cutoffDate.getTime()) as { total: number } | undefined;
    return row?.total ?? 0;
  }
}
