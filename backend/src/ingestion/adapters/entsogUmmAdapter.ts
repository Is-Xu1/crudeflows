import type { RawScrapedArticle, ScraperAdapter } from '../scraperContract.js';

interface EntsogUmmItem {
  id?: string;
  messageId?: string;
  marketParticipantName?: string;
  publicationDateTime?: string;
  eventStatus?: string;
  eventType?: string;
  unavailabilityType?: string;
  unavailabilityReason?: string;
  unitMeasure?: string;
  balancingZoneName?: string;
  affectedAssetName?: string;
  unavailableCapacity?: number | string;
  availableCapacity?: number | string;
  remarks?: string;
  isArchived?: boolean;
}

interface EntsogUmmResponse {
  urgentMarketMessages?: EntsogUmmItem[];
}

const BALANCING_ZONE_COORDS: Record<
  string,
  { lat: number; lon: number; placeName: string; country: string; cc: string }
> = {
  germany: { lat: 52.52, lon: 13.405, placeName: 'Berlin / THE', country: 'Germany', cc: 'DE' },
  'trading hub europe': { lat: 51.2277, lon: 6.7735, placeName: 'Düsseldorf (THE)', country: 'Germany', cc: 'DE' },
  netherlands: { lat: 52.3676, lon: 4.9041, placeName: 'Amsterdam (TTF)', country: 'Netherlands', cc: 'NL' },
  ttf: { lat: 52.3676, lon: 4.9041, placeName: 'Amsterdam (TTF)', country: 'Netherlands', cc: 'NL' },
  belgium: { lat: 50.8503, lon: 4.3517, placeName: 'Brussels / Zeebrugge', country: 'Belgium', cc: 'BE' },
  france: { lat: 48.8566, lon: 2.3522, placeName: 'Paris (PEG)', country: 'France', cc: 'FR' },
  italy: { lat: 45.4642, lon: 9.19, placeName: 'Milan (PSV)', country: 'Italy', cc: 'IT' },
  austria: { lat: 48.2082, lon: 16.3738, placeName: 'Baumgarten / Vienna', country: 'Austria', cc: 'AT' },
  poland: { lat: 52.2297, lon: 21.0122, placeName: 'Warsaw', country: 'Poland', cc: 'PL' },
  spain: { lat: 40.4168, lon: -3.7038, placeName: 'Madrid (PVB)', country: 'Spain', cc: 'ES' },
  'united kingdom': { lat: 51.5072, lon: -0.1276, placeName: 'London (NBP)', country: 'United Kingdom', cc: 'GB' },
  czech: { lat: 50.0755, lon: 14.4378, placeName: 'Prague', country: 'Czechia', cc: 'CZ' },
  hungary: { lat: 47.4979, lon: 19.0402, placeName: 'Budapest', country: 'Hungary', cc: 'HU' },
  slovakia: { lat: 48.1486, lon: 17.1077, placeName: 'Bratislava', country: 'Slovakia', cc: 'SK' },
  romania: { lat: 44.4268, lon: 26.1025, placeName: 'Bucharest', country: 'Romania', cc: 'RO' },
  greece: { lat: 37.9838, lon: 23.7275, placeName: 'Athens', country: 'Greece', cc: 'GR' },
  bulgaria: { lat: 42.6977, lon: 23.3219, placeName: 'Sofia', country: 'Bulgaria', cc: 'BG' },
};

function resolveZoneHint(zoneName?: string) {
  if (!zoneName) return undefined;
  const lower = zoneName.toLowerCase();
  for (const [key, val] of Object.entries(BALANCING_ZONE_COORDS)) {
    if (lower.includes(key)) {
      return {
        lat: val.lat,
        lon: val.lon,
        placeName: val.placeName,
        country: val.country,
        countryCode: val.cc,
      };
    }
  }
  return undefined;
}

/**
 * Fetches European gas pipeline Urgent Market Messages (UMMs) from ENTSOG
 * (completely free public API, no key required).
 */
export class EntsogUmmAdapter implements ScraperAdapter {
  readonly id = 'entsog-gas-umm';
  readonly name = 'ENTSOG European Gas Pipeline Outages & UMMs';
  readonly sourceType = 'api' as const;
  readonly status = 'active' as const;
  readonly pollIntervalMinutes = 15;

  async fetchRawArticles(): Promise<RawScrapedArticle[]> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8000);

      const sevenDaysAgo = new Date(
        Date.now() - 7 * 24 * 60 * 60 * 1000,
      )
        .toISOString()
        .slice(0, 10);

      const url = `https://transparency.entsog.eu/api/v1/urgentMarketMessages.json?limit=40&from=${sevenDaysAgo}`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'MonitoringTheSituation/0.1',
          Accept: 'application/json',
        },
      });
      clearTimeout(timer);

      if (!response.ok) {
        console.warn(`[ENTSOG] HTTP ${response.status}`);
        return [];
      }

      const data = (await response.json()) as EntsogUmmResponse;
      const results: RawScrapedArticle[] = [];

      for (const msg of data.urgentMarketMessages ?? []) {
        if (!msg.publicationDateTime) continue;

        const operator = msg.marketParticipantName ?? 'EU Gas TSO';
        const asset = msg.affectedAssetName ?? msg.balancingZoneName ?? 'Gas Interconnector';
        const unavailType = msg.unavailabilityType ?? msg.eventType ?? 'Capacity Notice';
        const reason = msg.unavailabilityReason ? ` (${msg.unavailabilityReason})` : '';
        const capInfo =
          msg.unavailableCapacity !== undefined && msg.unavailableCapacity !== null
            ? ` Unavailable: ${msg.unavailableCapacity} ${msg.unitMeasure ?? ''}.`
            : '';

        const zoneHint = resolveZoneHint(msg.balancingZoneName ?? operator);

        results.push({
          externalId: msg.id ? `entsog-${msg.id}` : undefined,
          title: `${operator}: ${unavailType} at ${asset}${reason}`.slice(0, 140),
          bodyOrExcerpt:
            `${msg.remarks ? `${msg.remarks.slice(0, 180)} ` : ''}${capInfo} Zone: ${msg.balancingZoneName ?? 'Europe'}.`.trim(),
          url: 'https://transparency.entsog.eu/',
          sourceName: 'ENTSOG Transparency',
          publishedAt: new Date(msg.publicationDateTime).toISOString(),
          locationHint: zoneHint,
          categoryHint: 'commodities',
          tags: ['gas', 'pipeline', 'europe'],
        });
      }

      return results;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[ENTSOG] Fetch error: ${msg}`);
      return [];
    }
  }
}
