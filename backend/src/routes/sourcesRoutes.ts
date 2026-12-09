import type { FastifyInstance } from 'fastify';
import type { IngestionPipeline } from '../ingestion/ingestionPipeline.js';
import type { ScraperRegistry } from '../ingestion/scraperContract.js';

export async function registerSourcesRoutes(
  app: FastifyInstance,
  registry: ScraperRegistry,
  pipeline: IngestionPipeline,
): Promise<void> {
  app.get('/api/sources', async () => {
    const adapters = registry.describeAll();
    const activeCount = adapters.filter((a) => a.status === 'active').length;

    return {
      status: activeCount > 0 ? 'active' : 'unconfigured',
      isRunning: pipeline.isRunning(),
      lastRun: pipeline.getLastStats(),
      registeredAdapters: adapters,
    };
  });

  app.post('/api/sources/refresh', async () => {
    const stats = await pipeline.runOnce();
    return {
      status: 'completed',
      stats,
    };
  });
}
