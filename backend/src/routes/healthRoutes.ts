import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import type { IngestionPipeline } from '../ingestion/ingestionPipeline.js';

export async function registerHealthRoutes(
  app: FastifyInstance,
  pipeline: IngestionPipeline,
): Promise<void> {
  app.get('/api/health', async () => {
    return {
      status: 'ok',
      service: 'monitoring-the-situation-backend',
      newsWindowDays: config.newsWindowDays,
      scrapersEnabled: true,
      ingestionRunning: pipeline.isRunning(),
      lastIngestion: pipeline.getLastStats(),
      timestamp: new Date().toISOString(),
    };
  });
}
