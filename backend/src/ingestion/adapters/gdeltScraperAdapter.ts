import { classifyNewsCategory } from '../categoryClassifier.js';
import type { RawScrapedArticle, ScraperAdapter } from '../scraperContract.js';

interface GdeltDocArticle {
  url?: string;
  title?: string;
  seendate?: string;
  domain?: string;
  sourcecountry?: string;
  language?: string;
}

interface GdeltDocResponse {
  articles?: GdeltDocArticle[];
}

function parseGdeltDate(seenDate?: string): string {
  // Format: YYYYMMDDTHHMMSSZ -> YYYY-MM-DDTHH:MM:SSZ
  if (!seenDate) return new Date().toISOString();
  const m = seenDate.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
  if (!m) return new Date().toISOString();
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`;
}

/**
 * Queries GDELT's free, no-key DOC 2.0 API for recent global articles.
 * Articles are then geolocated via OfflineGeocoder against GeoNames.
 */
export class GdeltScraperAdapter implements ScraperAdapter {
  readonly id = 'gdelt-doc-global';
  readonly name = 'GDELT Project DOC 2.0 Global News Feed';
  readonly sourceType = 'api' as const;
  readonly status = 'active' as const;
  readonly pollIntervalMinutes = 15;

  private readonly queries = [
    'sourcelang:eng (pipeline OR refinery OR LNG OR crude OR copper OR wheat OR "port strike" OR "force majeure" OR drought OR hurricane OR ceasefire)',
  ];

  async fetchRawArticles(): Promise<RawScrapedArticle[]> {
    const collected: RawScrapedArticle[] = [];

    for (const query of this.queries) {
      try {
        const params = new URLSearchParams({
          query,
          mode: 'artlist',
          format: 'json',
          timespan: '3d',
          maxrecords: '50',
          sort: 'datedesc',
        });

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);

        const response = await fetch(
          `https://api.gdeltproject.org/api/v2/doc/doc?${params.toString()}`,
          { signal: controller.signal },
        );
        clearTimeout(timer);

        if (!response.ok) {
          console.warn(`[GDELT] HTTP ${response.status}`);
          continue;
        }

        const data = (await response.json()) as GdeltDocResponse;
        for (const art of data.articles ?? []) {
          if (!art.title || !art.url) continue;
          const title = art.title.trim();
          const sourceName = art.domain ?? 'GDELT Wire';
          const category = classifyNewsCategory(title, 'geopolitics');

          collected.push({
            title,
            bodyOrExcerpt: art.sourcecountry
              ? `Reported via ${sourceName} (${art.sourcecountry}).`
              : `Reported via ${sourceName}.`,
            url: art.url,
            sourceName,
            publishedAt: parseGdeltDate(art.seendate),
            categoryHint: category,
            tags: art.sourcecountry ? [art.sourcecountry.toLowerCase()] : [],
          });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[GDELT] Query error: ${msg}`);
      }
    }

    return collected;
  }
}
