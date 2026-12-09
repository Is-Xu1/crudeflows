export type NewsCategory =
  | 'geopolitics'
  | 'economy'
  | 'commodities'
  | 'conflict'
  | 'climate'
  | 'technology'
  | 'society'
  | 'health';

export interface GeoLocation {
  lat: number;
  lon: number;
  placeName: string;
  region?: string;
  country: string;
  countryCode: string;
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  sourceName: string;
  publishedAt: string;
  location: GeoLocation;
  category: NewsCategory;
  importance: 1 | 2 | 3 | 4 | 5;
  tags: string[];
}

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface CategoryBreakdown {
  category: NewsCategory;
  count: number;
}

export interface RegionSummaryResponse {
  query: {
    days: number;
    bounds?: BoundingBox;
  };
  totalCount: number;
  generatedAt: string;
  summary: string;
  topThemes: CategoryBreakdown[];
  places: string[];
  items: NewsItem[];
}

export interface NewsFeedResponse {
  days: number;
  totalCount: number;
  dataMode: string;
  items: NewsItem[];
}

export interface WeatherAlertPolygon {
  id: string;
  event: string;
  severity: string;
  areaDesc: string;
  rings: Array<Array<[number, number]>>;
}

export interface HubWeatherReading {
  name: string;
  commodityFocus: string;
  lat: number;
  lon: number;
  tempC: number;
  windKmh: number;
  precipMm: number;
}

export interface ActiveStormPoint {
  id: string;
  name: string;
  classification: string;
  lat: number;
  lon: number;
  windMph: number;
}

export interface RiverGaugeReading {
  id: string;
  name: string;
  river: string;
  lat: number;
  lon: number;
  value: number;
  unit: string;
}

export interface WeatherLayerResponse {
  fetchedAt: string;
  alertPolygons: WeatherAlertPolygon[];
  commodityHubs: HubWeatherReading[];
  activeStorms: ActiveStormPoint[];
  riverGauges: RiverGaugeReading[];
}

export interface FirmsHotspot {
  lat: number;
  lon: number;
  frp: number;
  confidence: string;
  acqDate: string;
  acqTime: string;
}

export interface FirmsLayerResponse {
  configured: boolean;
  fetchedAt?: string;
  hotspots: FirmsHotspot[];
}

export interface MaritimeEventPoint {
  id: string;
  source: 'AIS' | 'GFW';
  type: string;
  cargoClass: 'oil-tanker' | 'lng-tanker' | 'vessel-event';
  lat: number;
  lon: number;
  heading: number | null;
  sog: number | null;
  destination: string;
  start: string;
  vesselName: string;
  flag: string;
}

export interface MaritimeLayerResponse {
  configured: boolean;
  cached?: boolean;
  loading?: boolean;
  fetchedAt?: string | null;
  corridorsQueried?: number;
  totalBoxes?: number;
  events: MaritimeEventPoint[];
}

export interface MaritimeStatusResponse {
  loading: boolean;
  completedBoxes: number;
  totalBoxes: number;
  currentCorridor: string;
  shipsLoaded: number;
  rateLimited: boolean;
  errorMessage: string | null;
  fetchedAt: string | null;
  events?: MaritimeEventPoint[];
}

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

export type OilGasMetricMode = 'production' | 'consumption' | 'discrepancy';

export interface OilGasBasin {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  radiusDeg: number;
  primaryType: 'oil' | 'gas' | 'both';
  oilProductionMbpd?: number;
  gasProductionBcfd?: number;
  notes: string;
}

export interface EnergyHubPort {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  kind: 'oil-hub' | 'lng-terminal' | 'port';
  role: string;
  liquidsThroughput?: string;
  vesselsPerDay?: string;
  background?: string;
}

export interface OilGasLayerResponse {
  configured: boolean;
  fetchedAt: string | null;
  countries: Record<string, CountryEnergyStats>;
  basins: OilGasBasin[];
  hubsAndPorts: EnergyHubPort[];
}

export interface ShippingLaneRoute {
  id: string;
  name: string;
  cargoKind: 'crude' | 'lng';
  dailyVolume: string;
  origin: string;
  destination: string;
  chokepoints: string;
  notes: string;
  waypoints: Array<[number, number]>;
}

export type LayerSignalDetail =
  | { kind: 'fire'; hotspot: FirmsHotspot }
  | { kind: 'maritime'; event: MaritimeEventPoint }
  | { kind: 'weather-hub'; hub: HubWeatherReading }
  | { kind: 'river-gauge'; gauge: RiverGaugeReading }
  | { kind: 'storm'; storm: ActiveStormPoint }
  | {
      kind: 'country-energy';
      countryName: string;
      iso3: string | null;
      stats: CountryEnergyStats | null;
    }
  | { kind: 'basin'; basin: OilGasBasin }
  | { kind: 'energy-hub'; hub: EnergyHubPort }
  | { kind: 'shipping-lane'; lane: ShippingLaneRoute };
