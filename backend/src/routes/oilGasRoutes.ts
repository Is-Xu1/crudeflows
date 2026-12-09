import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';
import {
  MAJOR_ENERGY_HUBS_PORTS,
  MAJOR_OIL_GAS_BASINS,
} from '../data/oilGasReference.js';

export interface CountryEnergyStats {
  iso3: string;
  countryName: string;
  period: string;
  totalLiquidsProductionTbpd: number | null;
  oilProductionTbpd: number | null;
  oilConsumptionTbpd: number | null;
  gasProductionBcf: number | null;
  gasConsumptionBcf: number | null;
}

interface EiaIntlRow {
  period?: string;
  productId?: string;
  activityId?: string;
  countryRegionId?: string;
  countryRegionName?: string;
  value?: string | number | null;
}

interface EiaDiskCache {
  fetchedAt: string;
  countries: Record<string, CountryEnergyStats>;
}

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

async function fetchEiaSeriesByCountry(
  apiKey: string,
  productId: string,
  activityId: string,
  unit: string,
): Promise<Map<string, { name: string; period: string; value: number }>> {
  const result = new Map<string, { name: string; period: string; value: number }>();

  // Fetch recent years (2025, 2024, 2023) sorted descending so first valid value per ISO3 is latest
  const url =
    `https://api.eia.gov/v2/international/data/?api_key=${encodeURIComponent(apiKey)}` +
    `&frequency=annual&data[0]=value` +
    `&facets[productId][]=${productId}` +
    `&facets[activityId][]=${activityId}` +
    `&facets[unit][]=${unit}` +
    `&start=2022` +
    `&sort[0][column]=period&sort[0][direction]=desc&length=2500`;

  const resp = await fetch(url);
  if (!resp.ok) {
    console.warn(`[EIA-INTL] HTTP ${resp.status} for product=${productId} activity=${activityId}`);
    return result;
  }

  const json = (await resp.json()) as {
    response?: { data?: EiaIntlRow[] };
  };

  for (const row of json.response?.data ?? []) {
    const iso3 = row.countryRegionId?.trim();
    if (!iso3 || iso3.length !== 3 || iso3 === 'WLD') continue;
    if (result.has(iso3)) continue;

    const val = Number(row.value);
    if (!Number.isFinite(val)) continue;

    result.set(iso3, {
      name: row.countryRegionName ?? iso3,
      period: String(row.period ?? ''),
      value: Number(val.toFixed(2)),
    });
  }

  return result;
}

export async function registerOilGasRoutes(
  app: FastifyInstance,
): Promise<void> {
  const cachePath = path.join(path.dirname(config.sqlitePath), 'eia-intl-cache-v2.json');
  let memCache: EiaDiskCache | null = null;

  const loadCache = (): EiaDiskCache | null => {
    if (memCache) return memCache;
    if (!fs.existsSync(cachePath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as EiaDiskCache;
      const age = Date.now() - Date.parse(parsed.fetchedAt);
      if (!Number.isNaN(age) && age < CACHE_TTL_MS && Object.keys(parsed.countries).length > 50) {
        memCache = parsed;
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  };

  app.get('/api/layers/oil-gas', async () => {
    let cached = loadCache();

    if (!cached && config.dataGovApiKey) {
      try {
        const [liquidsProd, oilProd, oilCons, gasProd, gasCons] = await Promise.all([
          fetchEiaSeriesByCountry(config.dataGovApiKey, '53', '1', 'TBPD'),
          fetchEiaSeriesByCountry(config.dataGovApiKey, '57', '1', 'TBPD'),
          fetchEiaSeriesByCountry(config.dataGovApiKey, '5', '2', 'TBPD'),
          fetchEiaSeriesByCountry(config.dataGovApiKey, '26', '1', 'BCF'),
          fetchEiaSeriesByCountry(config.dataGovApiKey, '26', '2', 'BCF'),
        ]);

        const countries: Record<string, CountryEnergyStats> = {};
        const allIso3 = new Set<string>([
          ...liquidsProd.keys(),
          ...oilProd.keys(),
          ...oilCons.keys(),
          ...gasProd.keys(),
          ...gasCons.keys(),
        ]);

        for (const iso3 of allIso3) {
          const lp = liquidsProd.get(iso3);
          const op = oilProd.get(iso3);
          const oc = oilCons.get(iso3);
          const gp = gasProd.get(iso3);
          const gc = gasCons.get(iso3);

          countries[iso3] = {
            iso3,
            countryName: lp?.name ?? op?.name ?? oc?.name ?? gp?.name ?? gc?.name ?? iso3,
            period: lp?.period ?? op?.period ?? oc?.period ?? gp?.period ?? gc?.period ?? '2024',
            totalLiquidsProductionTbpd: lp?.value ?? null,
            oilProductionTbpd: op?.value ?? null,
            oilConsumptionTbpd: oc?.value ?? null,
            gasProductionBcf: gp?.value ?? null,
            gasConsumptionBcf: gc?.value ?? null,
          };
        }

        cached = {
          fetchedAt: new Date().toISOString(),
          countries,
        };
        memCache = cached;
        fs.mkdirSync(path.dirname(cachePath), { recursive: true });
        fs.writeFileSync(cachePath, JSON.stringify(cached), 'utf-8');
      } catch (err) {
        console.warn('[EIA-INTL] Failed to build country energy cache:', err);
      }
    }

    return {
      configured: Boolean(config.dataGovApiKey),
      fetchedAt: cached?.fetchedAt ?? null,
      countries: cached?.countries ?? {},
      basins: MAJOR_OIL_GAS_BASINS,
      hubsAndPorts: MAJOR_ENERGY_HUBS_PORTS,
    };
  });
}
