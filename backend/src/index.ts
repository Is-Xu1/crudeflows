import cors from '@fastify/cors';
import Fastify from 'fastify';
import { config } from './config.js';
import { EntsogUmmAdapter } from './ingestion/adapters/entsogUmmAdapter.js';
import { GdeltScraperAdapter } from './ingestion/adapters/gdeltScraperAdapter.js';
import { NwsWeatherAdapter } from './ingestion/adapters/nwsWeatherAdapter.js';
import { RssScraperAdapter } from './ingestion/adapters/rssScraperAdapter.js';
import { UsgsEarthquakeAdapter } from './ingestion/adapters/usgsEarthquakeAdapter.js';
import { IngestionPipeline } from './ingestion/ingestionPipeline.js';
import { OfflineGeocoder } from './ingestion/offlineGeocoder.js';
import { ScraperRegistry } from './ingestion/scraperContract.js';
import { SqliteNewsRepository } from './repositories/sqliteNewsRepository.js';
import { registerCommoditiesRoutes } from './routes/commoditiesRoutes.js';
import { registerHealthRoutes } from './routes/healthRoutes.js';
import { registerNewsRoutes } from './routes/newsRoutes.js';
import { registerOilGasRoutes } from './routes/oilGasRoutes.js';
import { registerSourcesRoutes } from './routes/sourcesRoutes.js';
import { NewsService } from './services/newsService.js';

async function bootstrap(): Promise<void> {
  const app = Fastify({
    logger: true,
  });

  await app.register(cors, {
    origin: config.corsOrigin,
  });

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

  await registerHealthRoutes(app, ingestionPipeline);
  await registerNewsRoutes(app, newsService);
  await registerSourcesRoutes(app, scraperRegistry, ingestionPipeline);
  await registerCommoditiesRoutes(app);
  await registerOilGasRoutes(app);

  await app.listen({
    port: config.port,
    host: config.host,
  });

  // Kick off initial live ingestion immediately after server starts listening
  ingestionPipeline
    .runOnce()
    .then((stats) => {
      app.log.info({ ingestionStats: stats }, 'Initial live ingestion finished');
    })
    .catch((err) => {
      app.log.error({ err }, 'Initial live ingestion failed');
    });

  // Schedule recurring RSS + GDELT refreshes
  const intervalMs = config.ingestionIntervalMinutes * 60 * 1000;
  const timer = setInterval(() => {
    ingestionPipeline
      .runOnce()
      .then((stats) => {
        app.log.info({ ingestionStats: stats }, 'Scheduled ingestion finished');
      })
      .catch((err) => {
        app.log.error({ err }, 'Scheduled ingestion failed');
      });
  }, intervalMs);
  timer.unref();
}

bootstrap().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
