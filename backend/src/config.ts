import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

function readEnvFallback(key: string): string {
  const fromProcess = process.env[key];
  if (fromProcess) return fromProcess;

  const envPath = path.join(backendRoot, '.env');
  if (!fs.existsSync(envPath)) return '';

  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    if (trimmed.slice(0, eqIdx).trim() === key) {
      return trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, '');
    }
  }
  return '';
}

export const config = {
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? '0.0.0.0',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  /** Rolling retention & query window in days */
  newsWindowDays: 7,
  /** SQLite file path for persisted news items */
  sqlitePath:
    process.env.SQLITE_PATH ?? path.join(backendRoot, 'data', 'news.sqlite'),
  /** Offline GeoNames gazetteer built from cities15000 + countryInfo */
  gazetteerPath:
    process.env.GAZETTEER_PATH ??
    path.join(backendRoot, 'data', 'gazetteer.json'),
  /** Background ingestion cadence in minutes */
  ingestionIntervalMinutes: Number(process.env.INGESTION_INTERVAL_MINUTES ?? 15),
  /** Free api.data.gov key for EIA / USDA commodity endpoints */
  dataGovApiKey: readEnvFallback('DATA_GOV_API_KEY'),
  /** Free NASA FIRMS MAP_KEY for active thermal/wildfire anomalies */
  nasaFirmsMapKey: readEnvFallback('NASA_FIRMS_MAP_KEY'),
  /** Free Global Fishing Watch API token for maritime vessel layers */
  gfwApiToken: readEnvFallback('GFW_API_TOKEN'),
  /** Optional free AISStream.io WebSocket API key for supplementary tanker passes */
  aisstreamApiKey: readEnvFallback('AISSTREAM_API_KEY'),
} as const;
