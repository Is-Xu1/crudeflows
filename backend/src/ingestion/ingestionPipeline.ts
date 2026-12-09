import crypto from 'node:crypto';
import { config } from '../config.js';
import type { NewsRepository } from '../repositories/newsRepository.js';
import type { GeoLocation, NewsItem } from '../types/news.js';
import { estimateImportance } from './categoryClassifier.js';
import type { RawScrapedArticle, ScraperRegistry } from './scraperContract.js';

export interface GeocoderHook {
  resolve(article: RawScrapedArticle): Promise<GeoLocation | null>;
}

export interface IngestionRunStats {
  adaptersRun: number;
  rawFetched: number;
  geolocated: number;
  ingested: number;
  pruned: number;
  lastRunAt: string;
  durationMs: number;
}

function canonicalizeUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
      'smid',
      'at_medium',
      'at_campaign',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

export class IngestionPipeline {
  private activeRun: Promise<IngestionRunStats> | null = null;
  private lastStats: IngestionRunStats | null = null;

  constructor(
    private readonly repository: NewsRepository,
    private readonly registry: ScraperRegistry,
    private readonly geocoder?: GeocoderHook,
  ) {}

  getLastStats(): IngestionRunStats | null {
    return this.lastStats;
  }

  isRunning(): boolean {
    return this.activeRun !== null;
  }

  async runOnce(): Promise<IngestionRunStats> {
    if (this.activeRun) {
      return this.activeRun;
    }

    this.activeRun = this.executeRun().finally(() => {
      this.activeRun = null;
    });
    return this.activeRun;
  }

  private async executeRun(): Promise<IngestionRunStats> {
    const started = Date.now();
    const cutoff = new Date(
      Date.now() - config.newsWindowDays * 24 * 60 * 60 * 1000,
    );
    const activeAdapters = this.registry
      .getAll()
      .filter((adapter) => adapter.status === 'active');

    let rawFetched = 0;
    let geolocated = 0;
    let ingested = 0;

    const seenUrls = new Set<string>();
    const allNormalized: NewsItem[] = [];

    const adapterResults = await Promise.allSettled(
      activeAdapters.map((adapter) => adapter.fetchRawArticles()),
    );

    for (const res of adapterResults) {
      if (res.status !== 'fulfilled') continue;
      rawFetched += res.value.length;

      const batch = await this.normalizeBatch(res.value, cutoff, seenUrls);
      geolocated += batch.length;
      allNormalized.push(...batch);
    }

    if (allNormalized.length > 0) {
      ingested = await this.repository.upsertMany(allNormalized);
    }

    const pruned = await this.repository.pruneOlderThan(cutoff);

    const stats: IngestionRunStats = {
      adaptersRun: activeAdapters.length,
      rawFetched,
      geolocated,
      ingested,
      pruned,
      lastRunAt: new Date().toISOString(),
      durationMs: Date.now() - started,
    };

    this.lastStats = stats;
    return stats;
  }

  private async normalizeBatch(
    rawItems: RawScrapedArticle[],
    cutoff: Date,
    seenUrls: Set<string>,
  ): Promise<NewsItem[]> {
    const cutoffMs = cutoff.getTime();
    const results: NewsItem[] = [];

    for (const raw of rawItems) {
      const publishedMs = Date.parse(raw.publishedAt);
      if (Number.isNaN(publishedMs) || publishedMs < cutoffMs) {
        continue;
      }

      const cleanUrl = canonicalizeUrl(raw.url);
      if (seenUrls.has(cleanUrl)) {
        continue;
      }
      seenUrls.add(cleanUrl);

      const location = await this.resolveLocation(raw);
      if (!location) {
        continue;
      }

      const category = raw.categoryHint ?? 'geopolitics';
      const title = raw.title.trim();

      results.push({
        id: raw.externalId ?? this.hashUrl(cleanUrl),
        title,
        summary: raw.bodyOrExcerpt.trim() || `${raw.sourceName} report.`,
        url: cleanUrl,
        sourceName: raw.sourceName,
        publishedAt: new Date(publishedMs).toISOString(),
        location,
        category,
        importance: estimateImportance(title, category),
        tags: raw.tags ?? [],
      });
    }

    return results;
  }

  private async resolveLocation(
    raw: RawScrapedArticle,
  ): Promise<GeoLocation | null> {
    if (this.geocoder) {
      return this.geocoder.resolve(raw);
    }

    const hint = raw.locationHint;
    if (
      hint &&
      typeof hint.lat === 'number' &&
      typeof hint.lon === 'number' &&
      hint.placeName &&
      hint.country &&
      hint.countryCode
    ) {
      return {
        lat: hint.lat,
        lon: hint.lon,
        placeName: hint.placeName,
        region: hint.region,
        country: hint.country,
        countryCode: hint.countryCode,
      };
    }

    return null;
  }

  private hashUrl(url: string): string {
    return crypto.createHash('sha256').update(url).digest('hex').slice(0, 20);
  }
}
