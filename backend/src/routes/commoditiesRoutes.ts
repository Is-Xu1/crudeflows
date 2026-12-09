import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { config } from '../config.js';

interface WeatherAlertPolygon {
  id: string;
  event: string;
  severity: string;
  areaDesc: string;
  rings: Array<Array<[number, number]>>;
}

interface HubWeatherReading {
  name: string;
  commodityFocus: string;
  lat: number;
  lon: number;
  tempC: number;
  windKmh: number;
  precipMm: number;
}

interface ActiveStormPoint {
  id: string;
  name: string;
  classification: string;
  lat: number;
  lon: number;
  windMph: number;
}

interface RiverGaugeReading {
  id: string;
  name: string;
  river: string;
  lat: number;
  lon: number;
  value: number;
  unit: string;
}

interface FirmsHotspot {
  lat: number;
  lon: number;
  frp: number;
  confidence: string;
  acqDate: string;
  acqTime: string;
}

interface MaritimeEventPoint {
  id: string;
  source: 'AIS';
  type: string;
  cargoClass: 'oil-tanker' | 'lng-tanker';
  lat: number;
  lon: number;
  heading: number | null;
  sog: number | null;
  destination: string;
  start: string;
  vesselName: string;
  flag: string;
  chunkIndex?: number;
}

/** Max 10° x 10° boxes allowed by ais.openwaters.io without a commercial key */
const SHIPPING_ROUTE_BOXES: Array<{ name: string; bbox: string }> = [
  // Americas & North Atlantic Transit Corridor
  { name: 'US Gulf Coast', bbox: '24,-98,32,-88' },
  { name: 'US East Coast / Florida Straits', bbox: '22,-82,32,-72' },
  { name: 'US East Coast (NY / Norfolk)', bbox: '35,-76,43,-66' },
  { name: 'Nova Scotia / Grand Banks', bbox: '41,-66,48,-56' },
  { name: 'North Atlantic West (US/Canada)', bbox: '34,-72,44,-62' },
  { name: 'North Atlantic Central-West', bbox: '38,-60,48,-50' },
  { name: 'North Atlantic Mid', bbox: '40,-45,50,-35' },
  { name: 'Azores Mid-Atlantic Route', bbox: '34,-34,42,-24' },
  { name: 'North Atlantic Central-East', bbox: '42,-30,52,-20' },
  { name: 'North Atlantic Approach (Europe)', bbox: '44,-18,54,-8' },
  { name: 'Celtic Sea / Bay of Biscay', bbox: '44,-14,52,-4' },
  { name: 'Mid-Atlantic (Canary Route)', bbox: '26,-35,36,-25' },
  { name: 'Panama Canal & Caribbean', bbox: '6,-83,16,-73' },
  { name: 'South Atlantic Brazil', bbox: '-28,-48,-18,-38' },
  { name: 'South Atlantic Mid', bbox: '-22,-28,-12,-18' },
  { name: 'West Africa / Niger Delta', bbox: '0,0,8,10' },
  { name: 'Cape of Good Hope', bbox: '-37,14,-27,24' },

  // Europe, Mediterranean & Middle East Corridors
  { name: 'North Sea / Rotterdam', bbox: '48,-4,58,6' },
  { name: 'Skagerrak / West Baltic', bbox: '54,8,62,18' },
  { name: 'East Baltic / Primorsk', bbox: '56,18,62,28' },
  { name: 'Gibraltar / West Med', bbox: '34,-8,42,2' },
  { name: 'Suez / Eastern Med', bbox: '29,28,37,38' },
  { name: 'Red Sea / Bab el-Mandeb', bbox: '11,38,21,48' },
  { name: 'Strait of Hormuz / Persian Gulf', bbox: '22,48,30,58' },
  { name: 'Arabian Sea / Gulf of Oman', bbox: '15,56,25,66' },
  { name: 'Indian Ocean Central', bbox: '4,70,14,80' },

  // Asia-Pacific & Trans-Pacific Transit Corridor
  { name: 'Strait of Malacca / Singapore', bbox: '-2,98,8,108' },
  { name: 'South China Sea', bbox: '10,108,20,118' },
  { name: 'East China Sea / Shanghai', bbox: '25,118,35,128' },
  { name: 'Japan / Tokyo Bay', bbox: '31,130,39,140' },
  { name: 'North Pacific West (Off Japan)', bbox: '33,142,43,152' },
  { name: 'North Pacific Central-West', bbox: '35,160,45,170' },
  { name: 'North Pacific Mid (Dateline)', bbox: '36,-175,46,-165' },
  { name: 'North Pacific Central-East', bbox: '34,-155,44,-145' },
  { name: 'North Pacific East (Off California)', bbox: '32,-136,42,-126' },
  { name: 'US West Coast', bbox: '30,-125,40,-115' },
  { name: 'Mid-Pacific (Hawaii Route)', bbox: '18,-162,28,-152' },
];

const COMMODITY_HUBS: Array<{
  name: string;
  commodityFocus: string;
  lat: number;
  lon: number;
}> = [
  { name: 'Houston / Gulf Coast', commodityFocus: 'Crude & LNG', lat: 29.76, lon: -95.37 },
  { name: 'Iowa Corn Belt', commodityFocus: 'Corn & Soy', lat: 41.59, lon: -93.62 },
  { name: 'Rotterdam', commodityFocus: 'ARA Fuel & Gas', lat: 51.92, lon: 4.48 },
  { name: 'Strait of Hormuz', commodityFocus: 'Crude & LNG Transit', lat: 26.57, lon: 56.25 },
  { name: 'Suez / Port Said', commodityFocus: 'Maritime Chokepoint', lat: 30.8, lon: 32.3 },
  { name: 'Singapore', commodityFocus: 'Bunker & Refining', lat: 1.35, lon: 103.82 },
  { name: 'Santos', commodityFocus: 'Soy, Sugar & Coffee', lat: -23.96, lon: -46.33 },
  { name: 'Pilbara', commodityFocus: 'Iron Ore', lat: -20.73, lon: 116.85 },
  { name: 'Atacama', commodityFocus: 'Lithium & Copper', lat: -23.65, lon: -68.25 },
  { name: 'Odesa / Black Sea', commodityFocus: 'Wheat & Corn', lat: 46.48, lon: 30.73 },
  { name: 'Chicago / Midwest', commodityFocus: 'Grain & Rail', lat: 41.88, lon: -87.63 },
  { name: 'Calgary / Oil Sands', commodityFocus: 'Heavy Crude', lat: 51.05, lon: -114.07 },
  { name: 'Perth / NW Shelf', commodityFocus: 'LNG & Iron Ore', lat: -31.95, lon: 115.86 },
  { name: 'London / North Sea', commodityFocus: 'Brent & Gas', lat: 57.15, lon: -2.09 },
  { name: 'Tokyo Bay', commodityFocus: 'LNG Imports', lat: 35.45, lon: 139.65 },
  { name: 'Shanghai / Yangtze', commodityFocus: 'Metals & Ports', lat: 31.23, lon: 121.47 },
  { name: 'Durban', commodityFocus: 'Coal & Chrome', lat: -29.86, lon: 31.02 },
];

interface MaritimeDiskCache {
  fetchedAt: string;
  completed: boolean;
  corridorsQueried: number;
  totalBoxes: number;
  events: MaritimeEventPoint[];
}

interface MaritimeLoadState {
  loading: boolean;
  completedBoxes: number;
  totalBoxes: number;
  currentCorridor: string;
  shipsLoaded: number;
  rateLimited: boolean;
  errorMessage: string | null;
}

const MARITIME_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MARITIME_VESSEL_RETENTION_MS = 48 * 60 * 60 * 1000; // Keep historical in-transit sightings up to 48h
const MARITIME_CHUNK_COUNT = 8;

function chunkBoxes<T>(items: T[], chunkCount: number): T[][] {
  const size = Math.ceil(items.length / chunkCount);
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function loadGlobalRouteBoxes(): Array<{ name: string; bbox: string }> {
  const seenBbox = new Set<string>();
  const combined: Array<{ name: string; bbox: string }> = [];

  for (const box of SHIPPING_ROUTE_BOXES) {
    if (!seenBbox.has(box.bbox)) {
      seenBbox.add(box.bbox);
      combined.push(box);
    }
  }

  const tilesPath = path.join(
    path.dirname(config.sqlitePath),
    'global-ocean-tiles.json',
  );
  if (fs.existsSync(tilesPath)) {
    try {
      const tiles = JSON.parse(fs.readFileSync(tilesPath, 'utf-8')) as Array<{
        name: string;
        bbox: string;
      }>;
      for (const t of tiles) {
        if (!seenBbox.has(t.bbox)) {
          seenBbox.add(t.bbox);
          combined.push(t);
        }
      }
    } catch {
      // Fallback to priority boxes only
    }
  }

  return combined;
}

export async function registerCommoditiesRoutes(
  app: FastifyInstance,
): Promise<void> {
  let weatherCache: { expiresAt: number; data: unknown } | null = null;
  let firmsCache: { expiresAt: number; data: unknown } | null = null;

  const globalBoxes = loadGlobalRouteBoxes();
  const worldChunks = chunkBoxes(globalBoxes, MARITIME_CHUNK_COUNT);
  const maritimeCachePath = path.join(
    path.dirname(config.sqlitePath),
    'maritime-ais-cache-v2.json',
  );
  let maritimeMemCache: MaritimeDiskCache | null = null;
  let maritimePartialEvents: MaritimeEventPoint[] = [];
  let maritimePromise: Promise<void> | null = null;
  const maritimeState: MaritimeLoadState = {
    loading: false,
    completedBoxes: 0,
    totalBoxes: globalBoxes.length,
    currentCorridor: '',
    shipsLoaded: 0,
    rateLimited: false,
    errorMessage: null,
  };

  const isMaritimeCacheFresh = (cache: MaritimeDiskCache): boolean => {
    const age = Date.now() - Date.parse(cache.fetchedAt);
    return !Number.isNaN(age) && age < MARITIME_CACHE_TTL_MS;
  };

  const readMaritimeDiskCache = (): MaritimeDiskCache | null => {
    if (maritimeMemCache && maritimeMemCache.events.length > 0) {
      return maritimeMemCache;
    }
    if (!fs.existsSync(maritimeCachePath)) return null;
    try {
      const parsed = JSON.parse(
        fs.readFileSync(maritimeCachePath, 'utf-8'),
      ) as MaritimeDiskCache;
      if (Array.isArray(parsed.events) && parsed.events.length > 0) {
        maritimeMemCache = parsed;
        return parsed;
      }
    } catch {
      return null;
    }
    return null;
  };

  const loadMaritimeCache = (): MaritimeDiskCache | null => {
    const disk = readMaritimeDiskCache();
    if (disk && disk.completed && isMaritimeCacheFresh(disk)) {
      return disk;
    }
    return null;
  };

  const flushMaritimeDisk = (
    events: MaritimeEventPoint[],
    completed: boolean,
  ) => {
    if (events.length === 0) return;
    const cacheObj: MaritimeDiskCache = {
      fetchedAt: new Date().toISOString(),
      completed,
      corridorsQueried: maritimeState.completedBoxes,
      totalBoxes: globalBoxes.length,
      events,
    };
    maritimeMemCache = cacheObj;
    fs.mkdirSync(path.dirname(maritimeCachePath), { recursive: true });
    fs.writeFileSync(maritimeCachePath, JSON.stringify(cacheObj), 'utf-8');
  };

  const fetchSingleBox = async (
    route: { name: string; bbox: string },
    chunkIndex: number,
  ): Promise<{
    tankers: MaritimeEventPoint[];
    status: number;
    retryAfterMs: number | null;
    rateLimitRemaining: number | null;
  }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(
        `https://ais.openwaters.io/v1/vessels?bbox=${route.bbox}`,
        {
          signal: controller.signal,
          headers: { 'User-Agent': 'MonitoringTheSituation/0.1' },
        },
      );
      const retryAfterRaw = resp.headers.get('retry-after');
      const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
      const retryAfterMs =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : null;
      const remainingRaw = resp.headers.get('x-ratelimit-remaining');
      const remainingNum = remainingRaw !== null ? Number(remainingRaw) : NaN;
      const rateLimitRemaining = Number.isFinite(remainingNum)
        ? remainingNum
        : null;

      if (!resp.ok) {
        return {
          tankers: [],
          status: resp.status,
          retryAfterMs,
          rateLimitRemaining,
        };
      }
      const json = (await resp.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            mmsi?: number;
            type?: number;
            name?: string;
            flag?: string;
            cog?: number;
            heading?: number;
            sog?: number;
            destination?: string;
            seen?: string;
          };
        }>;
      };

      const tankers: MaritimeEventPoint[] = [];
      for (const f of json.features ?? []) {
        const p = f.properties;
        const coords = f.geometry?.coordinates;
        if (!p?.mmsi || !coords || coords.length < 2) continue;
        if (typeof p.type !== 'number' || p.type < 80 || p.type > 89) {
          continue;
        }

        const [lon, lat] = coords;
        const name = p.name?.trim() || `MMSI ${p.mmsi}`;
        const isLng = p.type === 84 || /\b(lng|lpg|gas)\b|gaslog/i.test(name);
        const rawHeading = p.heading;
        const cog = p.cog;
        const heading =
          typeof rawHeading === 'number' && rawHeading >= 0 && rawHeading < 360
            ? rawHeading
            : typeof cog === 'number' && cog >= 0 && cog < 360
              ? cog
              : null;
        const sog = typeof p.sog === 'number' ? p.sog : null;

        tankers.push({
          id: `ais-${p.mmsi}`,
          source: 'AIS',
          type: isLng ? 'LNG / Gas Tanker' : 'Oil / Product Tanker',
          cargoClass: isLng ? 'lng-tanker' : 'oil-tanker',
          lat,
          lon,
          heading,
          sog,
          destination: p.destination?.trim() || '',
          start: p.seen ?? '',
          vesselName: name,
          flag: p.flag?.trim() || '',
          chunkIndex,
        });
      }

      return { tankers, status: 200, retryAfterMs, rateLimitRemaining };
    } catch {
      return {
        tankers: [],
        status: 0,
        retryAfterMs: null,
        rateLimitRemaining: null,
      };
    } finally {
      clearTimeout(timer);
    }
  };

  const startMaritimeFetch = (seedCache: MaritimeDiskCache | null) => {
    if (maritimePromise) return;

    const isStaggeredRefresh = Boolean(
      seedCache && seedCache.completed && seedCache.events.length > 0,
    );
    const isResumingIncomplete = Boolean(
      seedCache && !seedCache.completed && seedCache.events.length > 0,
    );
    const chunkSize = Math.ceil(globalBoxes.length / MARITIME_CHUNK_COUNT);
    const startChunkIdx = isResumingIncomplete
      ? Math.min(
          worldChunks.length - 1,
          Math.floor((seedCache?.corridorsQueried ?? 0) / chunkSize),
        )
      : 0;

    const byMmsi = new Map<number, MaritimeEventPoint>();
    if (seedCache) {
      for (const ev of seedCache.events) {
        const mmsiNum = Number(ev.id.replace('ais-', ''));
        if (Number.isFinite(mmsiNum)) {
          byMmsi.set(mmsiNum, ev);
        }
      }
    }

    let completedBoxes = startChunkIdx * chunkSize;
    maritimeState.loading = true;
    maritimeState.completedBoxes = completedBoxes;
    maritimeState.totalBoxes = globalBoxes.length;
    maritimeState.currentCorridor =
      worldChunks[startChunkIdx]?.[0]?.name ?? globalBoxes[0]?.name ?? '';
    maritimeState.shipsLoaded = byMmsi.size;
    maritimeState.rateLimited = false;
    maritimeState.errorMessage = null;
    maritimePartialEvents = Array.from(byMmsi.values());

    maritimePromise = (async () => {
      // Polite sequential rate (~70 req/min max) to stay safely inside Open Waters limits
      let requestIntervalMs = 850;
      const interChunkStaggerMs = isStaggeredRefresh ? 12000 : 6000;
      let consecutiveRateLimits = 0;

      for (let chunkIdx = startChunkIdx; chunkIdx < worldChunks.length; chunkIdx++) {
        if (maritimeState.rateLimited) break;
        const chunk = worldChunks[chunkIdx];
        const chunkEvents: MaritimeEventPoint[] = [];

        for (let j = 0; j < chunk.length; j++) {
          if (maritimeState.rateLimited) break;
          const box = chunk[j];
          maritimeState.currentCorridor = `Chunk ${chunkIdx + 1}/${worldChunks.length}: ${box.name}`;

          let res = await fetchSingleBox(box, chunkIdx);
          let attempts = 0;
          while (
            (res.status === 429 || res.status === 403) &&
            attempts < 3
          ) {
            attempts += 1;
            consecutiveRateLimits += 1;
            requestIntervalMs = Math.min(2500, Math.round(requestIntervalMs * 1.5));
            const waitMs = Math.min(
              45000,
              Math.max(5000, res.retryAfterMs ?? 15000),
            );
            maritimeState.currentCorridor = `Rate-limit cooldown (${Math.round(waitMs / 1000)}s) — Chunk ${chunkIdx + 1}/${worldChunks.length}`;
            await new Promise((r) => setTimeout(r, waitMs));
            res = await fetchSingleBox(box, chunkIdx);
          }

          if (res.status === 429 || res.status === 403) {
            if (consecutiveRateLimits >= 3) {
              maritimeState.rateLimited = true;
              maritimeState.errorMessage = `AIS API rate limit reached (HTTP ${res.status}). Saved ${byMmsi.size} tankers loaded so far.`;
              break;
            }
          } else if (res.status === 200) {
            consecutiveRateLimits = 0;
          }

          for (const point of res.tankers) {
            chunkEvents.push(point);
            const mmsiNum = Number(point.id.replace('ais-', ''));
            if (Number.isFinite(mmsiNum)) {
              byMmsi.set(mmsiNum, point);
            }
          }

          completedBoxes += 1;
          maritimeState.completedBoxes = completedBoxes;
          maritimeState.shipsLoaded = byMmsi.size;
          maritimePartialEvents = Array.from(byMmsi.values());

          if (res.rateLimitRemaining !== null && res.rateLimitRemaining <= 2) {
            await new Promise((r) => setTimeout(r, 5000));
          } else if (j + 1 < chunk.length && !maritimeState.rateLimited) {
            await new Promise((r) => setTimeout(r, requestIntervalMs));
          }
        }

        // Retain historical in-transit vessels up to 48h while updating freshly scanned ones
        if (!maritimeState.rateLimited) {
          const cutoff = Date.now() - MARITIME_VESSEL_RETENTION_MS;
          for (const [mmsiNum, existing] of byMmsi.entries()) {
            const seenMs = existing.start ? Date.parse(existing.start) : NaN;
            if (Number.isFinite(seenMs) && seenMs < cutoff) {
              byMmsi.delete(mmsiNum);
            }
          }
          for (const point of chunkEvents) {
            const mmsiNum = Number(point.id.replace('ais-', ''));
            if (Number.isFinite(mmsiNum)) {
              byMmsi.set(mmsiNum, point);
            }
          }
          maritimeState.shipsLoaded = byMmsi.size;
          maritimePartialEvents = Array.from(byMmsi.values());
        }

        if (maritimePartialEvents.length > 0) {
          flushMaritimeDisk(
            maritimePartialEvents,
            isStaggeredRefresh ||
              (chunkIdx === worldChunks.length - 1 &&
                !maritimeState.rateLimited),
          );
        }

        if (chunkIdx + 1 < worldChunks.length && !maritimeState.rateLimited) {
          maritimeState.currentCorridor = `Staggering next chunk (${chunkIdx + 2}/${worldChunks.length})…`;
          await new Promise((r) => setTimeout(r, interChunkStaggerMs));
        }
      }

      // Optional 35s AISStream.io WebSocket burst to capture supplementary satellite/open-ocean tankers
      if (config.aisstreamApiKey && typeof WebSocket !== 'undefined') {
        try {
          maritimeState.currentCorridor = 'Sampling AISStream.io satellite/ocean passes (35s)…';
          await new Promise<void>((resolve) => {
            const ws = new WebSocket('wss://stream.aisstream.io/v0/stream');
            const staticMeta = new Map<
              number,
              { type: number; name: string; destination: string }
            >();
            const timer = setTimeout(() => {
              try {
                ws.close();
              } catch {
                // ignore
              }
              resolve();
            }, 35000);

            ws.onopen = () => {
              ws.send(
                JSON.stringify({
                  APIKey: config.aisstreamApiKey,
                  BoundingBoxes: [[[-60, -180], [80, 180]]],
                  FilterMessageTypes: ['PositionReport', 'ShipStaticData'],
                }),
              );
            };

            ws.onmessage = (evt) => {
              try {
                const msg = JSON.parse(String(evt.data)) as {
                  MessageType?: string;
                  MetaData?: {
                    MMSI?: number;
                    ShipName?: string;
                    latitude?: number;
                    longitude?: number;
                    time_utc?: string;
                  };
                  Message?: {
                    ShipStaticData?: {
                      Type?: number;
                      Name?: string;
                      Destination?: string;
                    };
                    PositionReport?: {
                      Cog?: number;
                      TrueHeading?: number;
                      Sog?: number;
                    };
                  };
                };
                const mmsi = msg.MetaData?.MMSI;
                if (!mmsi) return;

                if (msg.MessageType === 'ShipStaticData') {
                  const sd = msg.Message?.ShipStaticData;
                  if (sd && typeof sd.Type === 'number') {
                    staticMeta.set(mmsi, {
                      type: sd.Type,
                      name: (sd.Name ?? msg.MetaData?.ShipName ?? '').trim(),
                      destination: (sd.Destination ?? '').trim(),
                    });
                  }
                  return;
                }

                if (msg.MessageType === 'PositionReport') {
                  const meta = staticMeta.get(mmsi);
                  const existing = byMmsi.get(mmsi);
                  const isTanker =
                    (meta && meta.type >= 80 && meta.type <= 89) || Boolean(existing);
                  if (!isTanker) return;

                  const lat = msg.MetaData?.latitude;
                  const lon = msg.MetaData?.longitude;
                  if (typeof lat !== 'number' || typeof lon !== 'number') return;

                  const pr = msg.Message?.PositionReport;
                  const name =
                    meta?.name ||
                    msg.MetaData?.ShipName?.trim() ||
                    existing?.vesselName ||
                    `MMSI ${mmsi}`;
                  const isLng =
                    meta?.type === 84 ||
                    existing?.cargoClass === 'lng-tanker' ||
                    /\b(lng|lpg|gas)\b|gaslog/i.test(name);
                  const rawHeading = pr?.TrueHeading;
                  const cog = pr?.Cog;
                  const heading =
                    typeof rawHeading === 'number' && rawHeading >= 0 && rawHeading < 360
                      ? rawHeading
                      : typeof cog === 'number' && cog >= 0 && cog < 360
                        ? cog
                        : existing?.heading ?? null;

                  byMmsi.set(mmsi, {
                    id: `ais-${mmsi}`,
                    source: 'AIS',
                    type: isLng ? 'LNG / Gas Tanker' : 'Oil / Product Tanker',
                    cargoClass: isLng ? 'lng-tanker' : 'oil-tanker',
                    lat,
                    lon,
                    heading,
                    sog: typeof pr?.Sog === 'number' ? pr.Sog : existing?.sog ?? null,
                    destination: meta?.destination || existing?.destination || '',
                    start: msg.MetaData?.time_utc ?? new Date().toISOString(),
                    vesselName: name,
                    flag: existing?.flag ?? '',
                    chunkIndex: existing?.chunkIndex,
                  });
                }
              } catch {
                // ignore malformed frame
              }
            };

            ws.onerror = () => {
              clearTimeout(timer);
              resolve();
            };
          });
        } catch {
          // Ignore AISStream errors cleanly
        }
      }

      const finalEvents = Array.from(byMmsi.values());
      maritimePartialEvents = finalEvents;
      if (finalEvents.length > 0) {
        flushMaritimeDisk(finalEvents, !maritimeState.rateLimited);
      } else if (!maritimeState.rateLimited && !maritimeState.errorMessage) {
        maritimeState.errorMessage =
          'Unable to retrieve AIS vessels from Open Waters at this time.';
      }

      maritimeState.loading = false;
      maritimePromise = null;
    })();
  };

  app.get('/api/layers/weather-alerts', async () => {
    if (weatherCache && Date.now() < weatherCache.expiresAt) {
      return weatherCache.data;
    }

    const alerts: WeatherAlertPolygon[] = [];
    const hubs: HubWeatherReading[] = [];
    const activeStorms: ActiveStormPoint[] = [];
    const riverGauges: RiverGaugeReading[] = [];

    const nwsPromise = fetch(
      'https://api.weather.gov/alerts/active?status=actual&message_type=alert&severity=Extreme,Severe,Moderate',
      {
        headers: {
          'User-Agent': 'MonitoringTheSituation/0.1 (commodities-weather-layer)',
          Accept: 'application/geo+json',
        },
      },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: {
        features?: Array<{
          id?: string;
          geometry?: { type?: string; coordinates?: unknown } | null;
          properties?: { event?: string; severity?: string; areaDesc?: string };
        }>;
      } | null) => {
        if (!json?.features) return;
        for (const f of json.features) {
          if (!f.geometry || !f.properties?.event) continue;
          const rings: Array<Array<[number, number]>> = [];
          if (f.geometry.type === 'Polygon') {
            const coords = f.geometry.coordinates as Array<Array<[number, number]>>;
            if (coords[0]) rings.push(coords[0]);
          } else if (f.geometry.type === 'MultiPolygon') {
            const polys = f.geometry.coordinates as Array<Array<Array<[number, number]>>>;
            for (const poly of polys) {
              if (poly[0]) rings.push(poly[0]);
            }
          }
          if (rings.length === 0) continue;
          alerts.push({
            id: f.id ?? `${f.properties.event}-${alerts.length}`,
            event: f.properties.event,
            severity: f.properties.severity ?? 'Severe',
            areaDesc: f.properties.areaDesc ?? '',
            rings,
          });
          if (alerts.length >= 60) break;
        }
      })
      .catch((err) => console.warn('[WeatherLayer] NWS error:', err));

    const lats = COMMODITY_HUBS.map((h) => h.lat).join(',');
    const lons = COMMODITY_HUBS.map((h) => h.lon).join(',');
    const openMeteoPromise = fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,precipitation,wind_speed_10m`,
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: Array<{
        current?: {
          temperature_2m?: number;
          precipitation?: number;
          wind_speed_10m?: number;
        };
      }> | null) => {
        if (!Array.isArray(json)) return;
        json.forEach((entry, idx) => {
          const hub = COMMODITY_HUBS[idx];
          if (!hub || !entry?.current) return;
          hubs.push({
            name: hub.name,
            commodityFocus: hub.commodityFocus,
            lat: hub.lat,
            lon: hub.lon,
            tempC: Number(entry.current.temperature_2m ?? 0),
            windKmh: Number(entry.current.wind_speed_10m ?? 0),
            precipMm: Number(entry.current.precipitation ?? 0),
          });
        });
      })
      .catch((err) => console.warn('[WeatherLayer] Open-Meteo error:', err));

    const nhcPromise = fetch('https://www.nhc.noaa.gov/CurrentStorms.json', {
      headers: { 'User-Agent': 'MonitoringTheSituation/0.1' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: {
        activeStorms?: Array<{
          id?: string;
          name?: string;
          classification?: string;
          latitudeNumeric?: number;
          longitudeNumeric?: number;
          intensity?: number | string;
        }>;
      } | null) => {
        for (const s of json?.activeStorms ?? []) {
          if (
            typeof s.latitudeNumeric !== 'number' ||
            typeof s.longitudeNumeric !== 'number'
          ) {
            continue;
          }
          activeStorms.push({
            id: s.id ?? s.name ?? `storm-${activeStorms.length}`,
            name: s.name ?? 'Tropical System',
            classification: s.classification ?? 'TS',
            lat: s.latitudeNumeric,
            lon: s.longitudeNumeric,
            windMph: Number(s.intensity ?? 0),
          });
        }
      })
      .catch((err) => console.warn('[WeatherLayer] NHC error:', err));

    const usgsWaterPromise = fetch(
      'https://waterservices.usgs.gov/nwis/iv/?format=json&sites=07010000,07374000,03612500&parameterCd=00065',
      { headers: { 'User-Agent': 'MonitoringTheSituation/0.1' } },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: {
        value?: {
          timeSeries?: Array<{
            sourceInfo?: {
              siteName?: string;
              siteCode?: Array<{ value?: string }>;
              geoLocation?: {
                geogLocation?: { latitude?: number; longitude?: number };
              };
            };
            values?: Array<{
              value?: Array<{ value?: string }>;
            }>;
          }>;
        };
      } | null) => {
        for (const ts of json?.value?.timeSeries ?? []) {
          const geo = ts.sourceInfo?.geoLocation?.geogLocation;
          const rawVal = ts.values?.[0]?.value?.[0]?.value;
          const val = Number(rawVal);
          if (!geo?.latitude || !geo?.longitude || !Number.isFinite(val)) continue;
          riverGauges.push({
            id: ts.sourceInfo?.siteCode?.[0]?.value ?? `usgs-${riverGauges.length}`,
            name: ts.sourceInfo?.siteName ?? 'USGS River Gauge',
            river: 'Mississippi / Ohio System',
            lat: geo.latitude,
            lon: geo.longitude,
            value: Number(val.toFixed(2)),
            unit: 'ft',
          });
        }
      })
      .catch((err) => console.warn('[WeatherLayer] USGS Water error:', err));

    const kaubPromise = fetch(
      'https://pegelonline.wsv.de/webservices/rest-api/v2/stations/1d26e504-7f9e-480a-b52c-5932be6549ab/W/currentmeasurement.json',
      { headers: { 'User-Agent': 'MonitoringTheSituation/0.1' } },
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((json: { value?: number } | null) => {
        if (typeof json?.value === 'number') {
          riverGauges.push({
            id: 'rhine-kaub',
            name: 'Rhine at Kaub',
            river: 'Rhine',
            lat: 50.0854,
            lon: 7.765,
            value: json.value,
            unit: 'cm',
          });
        }
      })
      .catch((err) => console.warn('[WeatherLayer] Pegelonline Kaub error:', err));

    await Promise.all([
      nwsPromise,
      openMeteoPromise,
      nhcPromise,
      usgsWaterPromise,
      kaubPromise,
    ]);

    const payload = {
      fetchedAt: new Date().toISOString(),
      alertPolygons: alerts,
      commodityHubs: hubs,
      activeStorms,
      riverGauges,
    };

    weatherCache = { expiresAt: Date.now() + 10 * 60 * 1000, data: payload };
    return payload;
  });

  app.get('/api/layers/firms-fires', async () => {
    if (!config.nasaFirmsMapKey) {
      return { configured: false, hotspots: [] };
    }

    if (firmsCache && Date.now() < firmsCache.expiresAt) {
      return firmsCache.data;
    }

    const hotspots: FirmsHotspot[] = [];
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const url = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(config.nasaFirmsMapKey)}/MODIS_NRT/world/2`;
      const resp = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);

      if (resp.ok) {
        const csv = await resp.text();
        const lines = csv.split(/\r?\n/);
        // MODIS CSV: latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,instrument,confidence,version,bright_t31,frp,daynight
        for (let i = 1; i < lines.length; i += 1) {
          const line = lines[i];
          if (!line) continue;
          const cols = line.split(',');
          if (cols.length < 13) continue;

          const lat = Number(cols[0]);
          const lon = Number(cols[1]);
          const acqDate = cols[5];
          const acqTime = cols[6];
          const confidence = cols[9];
          const frp = Number(cols[12]);

          const confNum = Number(confidence);
          const lowConf =
            confidence === 'l' || (Number.isFinite(confNum) && confNum < 70);

          if (
            !Number.isFinite(lat) ||
            !Number.isFinite(lon) ||
            !Number.isFinite(frp) ||
            lowConf
          ) {
            continue;
          }

          hotspots.push({ lat, lon, frp, confidence, acqDate, acqTime });
        }

        // Keep highest-intensity thermal anomalies for crisp 60fps globe rendering
        hotspots.sort((a, b) => b.frp - a.frp);
        hotspots.splice(350);
      }
    } catch (err) {
      console.warn('[FIRMS] Fetch error:', err);
    }

    const payload = {
      configured: true,
      fetchedAt: new Date().toISOString(),
      hotspots,
    };
    firmsCache = { expiresAt: Date.now() + 15 * 60 * 1000, data: payload };
    return payload;
  });

  app.get('/api/layers/maritime-events', async () => {
    const freshCache = loadMaritimeCache();
    if (freshCache) {
      return {
        configured: true,
        cached: true,
        loading: false,
        fetchedAt: freshCache.fetchedAt,
        corridorsQueried: freshCache.corridorsQueried,
        totalBoxes: freshCache.totalBoxes,
        events: freshCache.events,
      };
    }

    const diskCache = readMaritimeDiskCache();
    startMaritimeFetch(diskCache);
    if (diskCache && diskCache.completed && diskCache.events.length > 0) {
      return {
        configured: true,
        cached: true,
        loading: false,
        fetchedAt: diskCache.fetchedAt,
        corridorsQueried: diskCache.corridorsQueried,
        totalBoxes: diskCache.totalBoxes,
        events: diskCache.events,
      };
    }

    return {
      configured: true,
      cached: false,
      loading: true,
      fetchedAt: null,
      corridorsQueried: maritimeState.completedBoxes,
      totalBoxes: maritimeState.totalBoxes,
      events: maritimePartialEvents,
    };
  });

  app.get<{ Querystring: { knownCount?: string } }>(
    '/api/layers/maritime-events/status',
    async (request) => {
      const knownCount = Number(request.query.knownCount ?? 0);
      const cached = loadMaritimeCache();
      const sourceEvents = maritimeState.loading
        ? maritimePartialEvents
        : (cached?.events ?? maritimePartialEvents);

      const shouldIncludeEvents =
        !maritimeState.loading ||
        sourceEvents.length - knownCount >= 120;

      return {
        loading: maritimeState.loading,
        completedBoxes: maritimeState.completedBoxes,
        totalBoxes: maritimeState.totalBoxes,
        currentCorridor: maritimeState.currentCorridor,
        shipsLoaded: maritimeState.shipsLoaded,
        rateLimited: maritimeState.rateLimited,
        errorMessage: maritimeState.errorMessage,
        fetchedAt: cached?.fetchedAt ?? null,
        events: shouldIncludeEvents ? sourceEvents : undefined,
      };
    },
  );
}
