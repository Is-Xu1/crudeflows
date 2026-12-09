import { feature } from 'topojson-client';
import type { CountryEnergyStats } from '../types/news';
import type { TopoJsonData } from './globeGeometry';

interface CountryPolygonRecord {
  id: string;
  name: string;
  rings: Array<Array<[number, number]>>;
  bbox: [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]
}

const NUMERIC_TO_ISO3: Record<string, string> = {
  '004': 'AFG', '008': 'ALB', '012': 'DZA', '024': 'AGO', '032': 'ARG',
  '036': 'AUS', '040': 'AUT', '031': 'AZE', '048': 'BHR', '050': 'BGD',
  '056': 'BEL', '068': 'BOL', '076': 'BRA', '096': 'BRN', '100': 'BGR',
  '104': 'MMR', '112': 'BLR', '116': 'KHM', '120': 'CMR', '124': 'CAN',
  '144': 'LKA', '148': 'TCD', '152': 'CHL', '156': 'CHN', '158': 'TWN',
  '170': 'COL', '178': 'COG', '180': 'COD', '188': 'CRI', '191': 'HRV',
  '192': 'CUB', '196': 'CYP', '203': 'CZE', '208': 'DNK', '214': 'DOM',
  '218': 'ECU', '222': 'SLV', '226': 'GNQ', '231': 'ETH', '233': 'EST',
  '246': 'FIN', '250': 'FRA', '266': 'GAB', '268': 'GEO', '276': 'DEU',
  '288': 'GHA', '300': 'GRC', '320': 'GTM', '328': 'GUY', '340': 'HND',
  '348': 'HUN', '356': 'IND', '360': 'IDN', '364': 'IRN', '368': 'IRQ',
  '372': 'IRL', '376': 'ISR', '380': 'ITA', '384': 'CIV', '392': 'JPN',
  '398': 'KAZ', '400': 'JOR', '404': 'KEN', '410': 'KOR', '414': 'KWT',
  '417': 'KGZ', '418': 'LAO', '422': 'LBN', '428': 'LVA', '434': 'LBY',
  '440': 'LTU', '442': 'LUX', '458': 'MYS', '484': 'MEX', '496': 'MNG',
  '504': 'MAR', '508': 'MOZ', '512': 'OMN', '516': 'NAM', '524': 'NPL',
  '528': 'NLD', '554': 'NZL', '558': 'NIC', '562': 'NER', '566': 'NGA',
  '578': 'NOR', '586': 'PAK', '591': 'PAN', '598': 'PNG', '600': 'PRY',
  '604': 'PER', '608': 'PHL', '616': 'POL', '620': 'PRT', '634': 'QAT',
  '642': 'ROU', '643': 'RUS', '682': 'SAU', '686': 'SEN', '688': 'SRB',
  '702': 'SGP', '703': 'SVK', '704': 'VNM', '705': 'SVN', '710': 'ZAF',
  '716': 'ZWE', '724': 'ESP', '729': 'SDN', '736': 'SDN', '740': 'SUR',
  '752': 'SWE', '756': 'CHE', '760': 'SYR', '764': 'THA', '780': 'TTO',
  '784': 'ARE', '788': 'TUN', '792': 'TUR', '795': 'TKM', '800': 'UGA',
  '804': 'UKR', '818': 'EGY', '826': 'GBR', '834': 'TZA', '840': 'USA',
  '858': 'URY', '860': 'UZB', '862': 'VEN', '887': 'YEM', '894': 'ZMB',
};

function pointInRing(lon: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];

    const intersect =
      yi > lat !== yj > lat &&
      lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export class CountryPolygonIndex {
  private readonly records: CountryPolygonRecord[] = [];

  constructor(topology: TopoJsonData) {
    const obj = topology.objects.countries;
    if (!obj) return;

    const geo = feature(topology, obj as Parameters<typeof feature>[1]) as unknown as {
      features?: Array<{
        id?: string | number;
        properties?: { name?: string };
        geometry?: { type?: string; coordinates?: unknown } | null;
      }>;
    };

    for (const f of geo.features ?? []) {
      const geom = f.geometry;
      if (!geom || !geom.coordinates) continue;

      const rings: Array<Array<[number, number]>> = [];
      if (geom.type === 'Polygon') {
        const poly = geom.coordinates as Array<Array<[number, number]>>;
        if (poly[0]) rings.push(poly[0]);
      } else if (geom.type === 'MultiPolygon') {
        const multi = geom.coordinates as Array<Array<Array<[number, number]>>>;
        for (const poly of multi) {
          if (poly[0]) rings.push(poly[0]);
        }
      }

      if (rings.length === 0) continue;

      let minLon = 180;
      let minLat = 90;
      let maxLon = -180;
      let maxLat = -90;
      for (const ring of rings) {
        for (const [lon, lat] of ring) {
          if (lon < minLon) minLon = lon;
          if (lon > maxLon) maxLon = lon;
          if (lat < minLat) minLat = lat;
          if (lat > maxLat) maxLat = lat;
        }
      }

      this.records.push({
        id: String(f.id ?? '').padStart(3, '0'),
        name: f.properties?.name ?? 'Unknown Country',
        rings,
        bbox: [minLon, minLat, maxLon, maxLat],
      });
    }
  }

  findAt(lon: number, lat: number): CountryPolygonRecord | null {
    for (const rec of this.records) {
      const [minLon, minLat, maxLon, maxLat] = rec.bbox;
      if (lon < minLon || lon > maxLon || lat < minLat || lat > maxLat) {
        continue;
      }
      for (const ring of rec.rings) {
        if (pointInRing(lon, lat, ring)) {
          return rec;
        }
      }
    }
    return null;
  }
}

export function resolveCountryEnergyStats(
  countryRecord: { id: string; name: string },
  countriesMap: Record<string, CountryEnergyStats>,
): { iso3: string | null; stats: CountryEnergyStats | null } {
  const iso3 = NUMERIC_TO_ISO3[countryRecord.id] ?? null;
  if (iso3 && countriesMap[iso3]) {
    return { iso3, stats: countriesMap[iso3] };
  }

  const normalized = countryRecord.name
    .toLowerCase()
    .replace('united states of america', 'united states')
    .replace('russian federation', 'russia')
    .trim();

  for (const [code, stats] of Object.entries(countriesMap)) {
    const candidate = stats.countryName.toLowerCase().trim();
    if (
      candidate === normalized ||
      candidate.includes(normalized) ||
      normalized.includes(candidate)
    ) {
      return { iso3: code, stats };
    }
  }

  return { iso3, stats: null };
}
