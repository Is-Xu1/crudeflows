import type { FastifyInstance } from 'fastify';
import type { NewsService } from '../services/newsService.js';
import type {
  BoundingBox,
  NewsCategory,
  NewsQueryParams,
  RadiusFilter,
} from '../types/news.js';

interface NewsQuerystring {
  days?: string;
  category?: NewsCategory;
  search?: string;
  minLat?: string;
  maxLat?: string;
  minLon?: string;
  maxLon?: string;
  lat?: string;
  lon?: string;
  radiusKm?: string;
}

interface RegionSummaryBody {
  ids?: string[];
  days?: number;
  category?: NewsCategory;
  search?: string;
  bounds?: BoundingBox;
  center?: RadiusFilter;
}

function parseNumber(value?: string): number | undefined {
  if (value === undefined || value === '') return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseQueryParams(query: NewsQuerystring): NewsQueryParams {
  const minLat = parseNumber(query.minLat);
  const maxLat = parseNumber(query.maxLat);
  const minLon = parseNumber(query.minLon);
  const maxLon = parseNumber(query.maxLon);

  const bounds: BoundingBox | undefined =
    minLat !== undefined &&
    maxLat !== undefined &&
    minLon !== undefined &&
    maxLon !== undefined
      ? { minLat, maxLat, minLon, maxLon }
      : undefined;

  const lat = parseNumber(query.lat);
  const lon = parseNumber(query.lon);
  const radiusKm = parseNumber(query.radiusKm);

  const center: RadiusFilter | undefined =
    lat !== undefined && lon !== undefined && radiusKm !== undefined
      ? { lat, lon, radiusKm }
      : undefined;

  return {
    days: parseNumber(query.days),
    category: query.category,
    search: query.search,
    bounds,
    center,
  };
}

export async function registerNewsRoutes(
  app: FastifyInstance,
  newsService: NewsService,
): Promise<void> {
  app.get<{ Querystring: NewsQuerystring }>(
    '/api/news',
    async (request) => {
      const params = parseQueryParams(request.query);
      const result = await newsService.getRecentNews(params);
      return {
        days: result.days,
        totalCount: result.items.length,
        dataMode: 'live-rss-gdelt',
        items: result.items,
      };
    },
  );

  app.post<{ Body: RegionSummaryBody }>(
    '/api/news/region-summary',
    async (request) => {
      const body = request.body ?? {};
      return newsService.getRegionSummary({
        ids: body.ids,
        days: body.days,
        category: body.category,
        search: body.search,
        bounds: body.bounds,
        center: body.center,
      });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/api/news/:id',
    async (request, reply) => {
      const item = await newsService.getNewsById(request.params.id);
      if (!item) {
        return reply.code(404).send({ error: 'News item not found' });
      }
      return item;
    },
  );
}
