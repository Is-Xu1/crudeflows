import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import { config } from '../config.js';
import { EntsogUmmAdapter } from '../ingestion/adapters/entsogUmmAdapter.js';
import { GdeltScraperAdapter } from '../ingestion/adapters/gdeltScraperAdapter.js';
import { NwsWeatherAdapter } from '../ingestion/adapters/nwsWeatherAdapter.js';
import { RssScraperAdapter } from '../ingestion/adapters/rssScraperAdapter.js';
import { UsgsEarthquakeAdapter } from '../ingestion/adapters/usgsEarthquakeAdapter.js';
import { IngestionPipeline } from '../ingestion/ingestionPipeline.js';
import { OfflineGeocoder } from '../ingestion/offlineGeocoder.js';
import { ScraperRegistry } from '../ingestion/scraperContract.js';
import { SqliteNewsRepository } from '../repositories/sqliteNewsRepository.js';
import { registerCommoditiesRoutes } from '../routes/commoditiesRoutes.js';
import { registerNewsRoutes } from '../routes/newsRoutes.js';
import { registerOilGasRoutes } from '../routes/oilGasRoutes.js';
import { NewsService } from '../services/newsService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..', '..');
const outputDir = path.join(repoRoot, 'frontend', 'public', 'data');

const args = new Set(process.argv.slice(2));
const skipNews = args.has('--skip-news');
const skipAis = args.has('--skip-ais');

function writeJson(filename: string, payload: unknown): void {
  fs.mkdirSync(outputDir, { recursive: true });
  const target = path.join(outputDir, filename);
  fs.writeFileSync(target, JSON.stringify(payload), 'utf-8');
  const sizeKb = (fs.statSync(target).size / 1024).toFixed(1);
  console.log(`[Snapshot] Wrote ${filename} (${sizeKb} KB)`);
}

async function main(): Promise<void> {
  const app = Fastify({ logger: false });

  const repository = new SqliteNewsRepository(config.sqlitePath);
  const newsService = new NewsService(repository);
  const geocoder = new OfflineGeocoder(config.gazetteerPath);

  const scraperRegistry = new ScraperRegistry();
  scraperRegistry.register(new RssScraperAdapter());
  scraperRegistry.register(new GdeltScraperAdapter());
  scraperRegistry.register(new NwsWeatherAdapter());
  scraperRegistry.register(new UsgsEarthquakeAdapter());
  scraperRegistry.register(new EntsogUmmAdapter());

  const ingestionPipeline = new IngestionPipeline(
    repository,
    scraperRegistry,
    geocoder,
  );

  await registerNewsRoutes(app, newsService);
  await registerCommoditiesRoutes(app);
  await registerOilGasRoutes(app);
  await app.ready();

  if (!skipNews) {
    console.log('[Snapshot] Running RSS + GDELT news ingestion...');
    const stats = await ingestionPipeline.runOnce();
    console.log('[Snapshot] Ingestion stats:', stats);
  }

  const newsRes = await app.inject({ method: 'GET', url: '/api/news?days=7' });
  if (newsRes.statusCode === 200) {
    writeJson('news.json', newsRes.json());
  } else {
    console.warn(`[Snapshot] /api/news failed with ${newsRes.statusCode}`);
  }

  console.log('[Snapshot] Exporting weather, FIRMS, and Oil & Gas layers...');
  const [weatherRes, firmsRes, oilGasRes] = await Promise.all([
    app.inject({ method: 'GET', url: '/api/layers/weather-alerts' }),
    app.inject({ method: 'GET', url: '/api/layers/firms-fires' }),
    app.inject({ method: 'GET', url: '/api/layers/oil-gas' }),
  ]);

  if (weatherRes.statusCode === 200) writeJson('weather.json', weatherRes.json());
  if (firmsRes.statusCode === 200) writeJson('firms.json', firmsRes.json());
  if (oilGasRes.statusCode === 200) writeJson('oil-gas.json', oilGasRes.json());

  if (!skipAis) {
    console.log('[Snapshot] Exporting Maritime AIS layer...');
    const initRes = await app.inject({
      method: 'GET',
      url: '/api/layers/maritime-events',
    });
    const initData = initRes.json() as {
      loading?: boolean;
      events?: unknown[];
      fetchedAt?: string | null;
      corridorsQueried?: number;
      totalBoxes?: number;
    };

    const statusInitRes = await app.inject({
      method: 'GET',
      url: '/api/layers/maritime-events/status?knownCount=0',
    });
    const statusInit = statusInitRes.json() as {
      loading: boolean;
      completedBoxes: number;
      totalBoxes: number;
      fetchedAt: string | null;
      events?: unknown[];
    };

    if (!initData.loading && !statusInit.loading) {
      writeJson('maritime.json', {
        ...initData,
        cached: true,
        loading: false,
      });
    } else {
      console.log(
        '[Snapshot] Maritime 2h cache expired or incomplete; waiting for staggered AIS sweep to finish...',
      );
      const deadline = Date.now() + 14 * 60 * 1000;
      let latestEvents = statusInit.events ?? initData.events ?? [];
      let fetchedAt: string | null =
        statusInit.fetchedAt ?? initData.fetchedAt ?? null;
      let completedBoxes =
        statusInit.completedBoxes || initData.corridorsQueried || 0;
      let totalBoxes = statusInit.totalBoxes || initData.totalBoxes || 450;

      while (Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 4000));
        const stRes = await app.inject({
          method: 'GET',
          url: '/api/layers/maritime-events/status?knownCount=0',
        });
        const st = stRes.json() as {
          loading: boolean;
          completedBoxes: number;
          totalBoxes: number;
          shipsLoaded: number;
          currentCorridor: string;
          rateLimited: boolean;
          fetchedAt: string | null;
          events?: unknown[];
        };
        completedBoxes = st.completedBoxes;
        totalBoxes = st.totalBoxes;
        if (st.fetchedAt) fetchedAt = st.fetchedAt;
        if (st.events && st.events.length > 0) latestEvents = st.events;

        console.log(
          `[Snapshot] AIS ${st.completedBoxes}/${st.totalBoxes} (${st.shipsLoaded} vessels) - ${st.currentCorridor}`,
        );

        if (!st.loading) break;
      }

      writeJson('maritime.json', {
        configured: true,
        cached: true,
        loading: false,
        fetchedAt: fetchedAt ?? new Date().toISOString(),
        corridorsQueried: completedBoxes,
        totalBoxes,
        events: latestEvents,
      });
    }
  }

  await app.close();
  console.log('[Snapshot] All snapshots exported cleanly.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[Snapshot] Failed:', err);
    process.exit(1);
  });
