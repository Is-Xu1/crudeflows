import { config } from '../config.js';
import type { NewsRepository } from '../repositories/newsRepository.js';
import type {
  CategoryBreakdown,
  NewsCategory,
  NewsItem,
  NewsQueryParams,
  RegionSummaryResponse,
} from '../types/news.js';

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'this', 'that', 'these', 'those', 'it', 'its', 'they',
  'their', 'them', 'he', 'she', 'his', 'her', 'we', 'our', 'you', 'your', 'not',
  'no', 'nor', 'so', 'than', 'too', 'very', 'just', 'over', 'after', 'before',
  'into', 'out', 'up', 'down', 'about', 'against', 'between', 'through', 'during',
  'under', 'above', 'new', 'says', 'said', 'say', 'amid', 'more', 'most', 'all',
  'some', 'any', 'how', 'why', 'what', 'when', 'where', 'who', 'which', 'while',
  'news', 'report', 'reports', 'live', 'updates', 'update', 'world', 'global',
]);

interface StoryCluster {
  lead: NewsItem;
  tokens: Set<string>;
  sources: Set<string>;
  count: number;
}

function tokenize(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export class NewsService {
  constructor(private readonly repository: NewsRepository) {}

  private clampDays(days?: number): number {
    if (days === undefined || Number.isNaN(days)) {
      return config.newsWindowDays;
    }
    return Math.min(config.newsWindowDays, Math.max(1, Math.floor(days)));
  }

  private getCutoffDate(days: number): Date {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }

  async getRecentNews(params: NewsQueryParams = {}): Promise<{
    days: number;
    items: NewsItem[];
  }> {
    const days = this.clampDays(params.days);
    const cutoff = this.getCutoffDate(days);
    const items = await this.repository.query(params, cutoff);
    return { days, items };
  }

  async getNewsById(id: string): Promise<NewsItem | null> {
    return this.repository.findById(id);
  }

  /**
   * Synthesizes a zero-AI regional briefing using headline clustering
   * (Jaccard token similarity) and TF keyword extraction.
   */
  async getRegionSummary(
    params: NewsQueryParams,
  ): Promise<RegionSummaryResponse> {
    const { days, items } = await this.getRecentNews(params);

    const categoryCounts = new Map<NewsCategory, number>();
    const placeSet = new Set<string>();

    for (const item of items) {
      categoryCounts.set(
        item.category,
        (categoryCounts.get(item.category) ?? 0) + 1,
      );
      placeSet.add(`${item.location.placeName}, ${item.location.countryCode}`);
    }

    const topThemes: CategoryBreakdown[] = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    const places = Array.from(placeSet);
    const summary = this.buildClusteredSummary(items, topThemes, places, days);

    return {
      query: {
        days,
        bounds: params.bounds,
        center: params.center,
      },
      totalCount: items.length,
      generatedAt: new Date().toISOString(),
      summary,
      topThemes,
      places,
      items,
    };
  }

  private buildClusteredSummary(
    items: NewsItem[],
    topThemes: CategoryBreakdown[],
    places: string[],
    days: number,
  ): string {
    if (items.length === 0) {
      return `No recorded news signals in this selected region over the past ${days} days.`;
    }

    // Group near-duplicate headlines into distinct story clusters
    const clusters: StoryCluster[] = [];
    for (const item of items) {
      const tokens = tokenize(item.title);
      let matched: StoryCluster | null = null;
      for (const cluster of clusters) {
        if (jaccardSimilarity(tokens, cluster.tokens) >= 0.34) {
          matched = cluster;
          break;
        }
      }
      if (matched) {
        matched.count += 1;
        matched.sources.add(item.sourceName);
      } else {
        clusters.push({
          lead: item,
          tokens,
          sources: new Set([item.sourceName]),
          count: 1,
        });
      }
    }

    // Extract top recurring keywords across the region's headlines & summaries
    const termCounts = new Map<string, number>();
    for (const item of items) {
      const itemTokens = tokenize(`${item.title} ${item.summary}`);
      for (const t of itemTokens) {
        termCounts.set(t, (termCounts.get(t) ?? 0) + 1);
      }
    }
    const topKeywords = Array.from(termCounts.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([word]) => word);

    const placePreview =
      places.length <= 3
        ? places.join('; ')
        : `${places.slice(0, 3).join('; ')} and ${places.length - 3} more locations`;

    const themeText = topThemes
      .slice(0, 3)
      .map((t) => `${t.category} (${t.count})`)
      .join(', ');

    const topCluster = [...clusters].sort((a, b) => b.count - a.count)[0];
    const sourceText =
      topCluster.count > 1
        ? `${topCluster.count} reports across ${Array.from(topCluster.sources).slice(0, 3).join(', ')}`
        : topCluster.lead.sourceName;

    const keywordClause =
      topKeywords.length > 0 ? ` Key topics: ${topKeywords.join(', ')}.` : '';

    return `${items.length} ${items.length === 1 ? 'report' : 'reports'} (${clusters.length} ${clusters.length === 1 ? 'story' : 'stories'}) over the last ${days} days across ${placePreview}. Themes: ${themeText}.${keywordClause} Lead signal: "${topCluster.lead.title}" (${sourceText}).`;
  }
}
