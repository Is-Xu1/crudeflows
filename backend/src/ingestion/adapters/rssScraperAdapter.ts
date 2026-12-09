import Parser from 'rss-parser';
import { classifyNewsCategory } from '../categoryClassifier.js';
import { GLOBAL_RSS_FEEDS, type FeedDefinition } from '../feedCatalog.js';
import type { RawScrapedArticle, ScraperAdapter } from '../scraperContract.js';

function cleanExcerpt(raw?: string): string {
  if (!raw) return '';
  const stripped = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();

  if (stripped.length <= 280) return stripped;
  const sliced = stripped.slice(0, 277);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${lastSpace > 180 ? sliced.slice(0, lastSpace) : sliced}…`;
}

export class RssScraperAdapter implements ScraperAdapter {
  readonly id = 'rss-global-feeds';
  readonly name = 'Global & Regional RSS Feeds (NYT, FT, BBC, Al Jazeera, Guardian, DW, France 24, NPR, UN)';
  readonly sourceType = 'rss' as const;
  readonly status = 'active' as const;
  readonly pollIntervalMinutes = 15;

  private readonly parser: Parser;
  private readonly feeds: FeedDefinition[];

  constructor(feeds: FeedDefinition[] = GLOBAL_RSS_FEEDS) {
    this.feeds = feeds;
    this.parser = new Parser({
      timeout: 8000,
      headers: {
        'User-Agent':
          'MonitoringTheSituation/0.1 (+https://github.com/monitoring-the-situation)',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });
  }

  async fetchRawArticles(): Promise<RawScrapedArticle[]> {
    const articles: RawScrapedArticle[] = [];
    const batchSize = 6;

    for (let i = 0; i < this.feeds.length; i += batchSize) {
      const batch = this.feeds.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map((feed) => this.fetchSingleFeed(feed)),
      );

      for (const result of results) {
        if (result.status === 'fulfilled') {
          articles.push(...result.value);
        }
      }
    }

    return articles;
  }

  private async fetchSingleFeed(
    feedDef: FeedDefinition,
  ): Promise<RawScrapedArticle[]> {
    try {
      const parsed = await this.parser.parseURL(feedDef.url);
      const items = parsed.items ?? [];
      const output: RawScrapedArticle[] = [];

      for (const entry of items.slice(0, 20)) {
        const title = entry.title?.trim();
        const link = entry.link?.trim();
        if (!title || !link) continue;

        const publishedRaw =
          entry.isoDate ?? entry.pubDate ?? new Date().toISOString();
        const excerpt = cleanExcerpt(
          entry.contentSnippet ?? entry.content ?? entry.summary,
        );
        const category = classifyNewsCategory(
          `${title} ${excerpt}`,
          feedDef.defaultCategory,
        );

        const tags = Array.isArray(entry.categories)
          ? entry.categories
              .map((c) => (typeof c === 'string' ? c : ''))
              .filter(Boolean)
              .slice(0, 4)
          : [];

        output.push({
          title,
          bodyOrExcerpt:
            excerpt || `Headline report from ${feedDef.sourceName}.`,
          url: link,
          sourceName: feedDef.sourceName,
          publishedAt: publishedRaw,
          locationHint: feedDef.regionHint,
          categoryHint: category,
          tags,
        });
      }

      return output;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[RSS] Failed ${feedDef.id} (${feedDef.url}): ${msg}`);
      return [];
    }
  }
}
