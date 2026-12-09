import { ArrowUpRight, MapPin, X } from 'lucide-react';
import type {
  BoundingBox,
  LayerSignalDetail,
  NewsItem,
  RegionSummaryResponse,
} from '../types/news';
import { CATEGORY_COLORS } from '../utils/categoryColors';
import { formatBoundsLabel, formatRelativeTime } from '../utils/geo';

interface RegionNewsPanelProps {
  selectedBounds: BoundingBox | null;
  selectedCluster: NewsItem[] | null;
  clusterTitle?: string | null;
  regionSummary: RegionSummaryResponse | null;
  selectedItem: NewsItem | null;
  selectedLayerSignal: LayerSignalDetail | null;
  loading: boolean;
  onClose: () => void;
  onFocusLocation: (lat: number, lon: number) => void;
}

export function RegionNewsPanel({
  selectedBounds,
  selectedCluster,
  clusterTitle,
  regionSummary,
  selectedItem,
  selectedLayerSignal,
  loading,
  onClose,
  onFocusLocation,
}: RegionNewsPanelProps) {
  if (!selectedBounds && !selectedCluster && !selectedItem && !selectedLayerSignal) {
    return null;
  }

  if (selectedLayerSignal) {
    return (
      <LayerSignalCard
        signal={selectedLayerSignal}
        onClose={onClose}
        onFocusLocation={onFocusLocation}
      />
    );
  }

  const items: NewsItem[] = regionSummary
    ? regionSummary.items
    : selectedCluster
      ? selectedCluster
      : selectedItem
        ? [selectedItem]
        : [];

  const isMulti = Boolean(selectedBounds || selectedCluster);
  const clusterPlaces = selectedCluster
    ? Array.from(
        new Set(
          selectedCluster.map(
            (i) => `${i.location.placeName}, ${i.location.countryCode}`,
          ),
        ),
      )
    : [];

  return (
    <aside className="pointer-events-auto flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border border-white/12 bg-[#16191d]/92 shadow-2xl backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono-tech text-[10px] tracking-wider text-blue-400 uppercase">
              {selectedBounds
                ? 'Region Brief · Last 7 Days'
                : clusterTitle
                  ? `24h Cycle · ${clusterTitle}`
                  : selectedCluster
                    ? 'Overlapping Pings · Last 7 Days'
                    : 'Signal Detail'}
            </span>
          </div>
          <h2 className="mt-1 truncate text-sm font-semibold text-zinc-100">
            {isMulti
              ? `${items.length} ${items.length === 1 ? 'Report' : 'Reports'} ${selectedBounds ? 'in Area' : clusterTitle ? 'in Hour' : 'at Location'}`
              : `${selectedItem?.location.placeName}, ${selectedItem?.location.country}`}
          </h2>
          {selectedBounds && (
            <p className="mt-0.5 font-mono-tech text-[11px] text-zinc-500">
              {formatBoundsLabel(selectedBounds)}
            </p>
          )}
          {selectedCluster && clusterPlaces.length > 0 && (
            <p className="mt-0.5 truncate font-mono-tech text-[11px] text-zinc-500">
              {clusterPlaces.length <= 2
                ? clusterPlaces.join(' · ')
                : `${clusterPlaces.slice(0, 2).join(' · ')} +${clusterPlaces.length - 2} more`}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close region panel"
          className="rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Regional summary */}
      <div className="border-b border-white/10 bg-[#1b1f24]/60 px-4 py-3">
        {loading ? (
          <p className="text-xs text-zinc-400">Synthesizing regional brief…</p>
        ) : regionSummary ? (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-zinc-300">
              {regionSummary.summary}
            </p>

            {regionSummary.topThemes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {regionSummary.topThemes.map((theme) => (
                  <span
                    key={theme.category}
                    className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-white/5 px-2 py-0.5 font-mono-tech text-[10px] text-zinc-300 uppercase"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{
                        backgroundColor: CATEGORY_COLORS[theme.category],
                      }}
                    />
                    {theme.category} · {theme.count}
                  </span>
                ))}
              </div>
            )}
          </div>
        ) : selectedItem ? (
          <p className="text-xs leading-relaxed text-zinc-300">
            {selectedItem.summary}
          </p>
        ) : null}
      </div>

      {/* Article list with links */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {!loading && items.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-xs text-zinc-400">
              No news signals recorded inside this region over the last 7 days.
            </p>
            <p className="mt-1 text-[11px] text-zinc-500">
              Try dragging a wider area or clearing category filters.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-lg border border-white/8 bg-[#1d2127]/75 p-3 transition hover:border-white/18"
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      onFocusLocation(item.location.lat, item.location.lon)
                    }
                    className="flex items-center gap-1 truncate text-zinc-400 transition hover:text-blue-300"
                    title="Center globe on this location"
                  >
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">
                      {item.location.placeName}
                      {item.location.region ? `, ${item.location.region}` : ''} ·{' '}
                      {item.location.countryCode}
                    </span>
                  </button>
                  <span className="shrink-0 font-mono-tech text-[10px] text-zinc-500">
                    {formatRelativeTime(item.publishedAt)}
                  </span>
                </div>

                <h3 className="mt-1.5 text-xs font-medium leading-snug text-zinc-100">
                  {item.title}
                </h3>

                <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-400">
                  {item.summary}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/6 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-medium text-zinc-300">
                      {item.sourceName}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded bg-white/5 px-1.5 py-0.5 font-mono-tech text-[9px] text-zinc-400 uppercase">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: CATEGORY_COLORS[item.category],
                        }}
                      />
                      {item.category}
                    </span>
                  </div>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 transition hover:text-blue-300"
                  >
                    Source
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}

function LayerSignalCard({
  signal,
  onClose,
  onFocusLocation,
}: {
  signal: LayerSignalDetail;
  onClose: () => void;
  onFocusLocation: (lat: number, lon: number) => void;
}) {
  let badge = '';
  let title = '';
  let coords = { lat: 0, lon: 0 };
  let rows: Array<{ label: string; value: string }> = [];
  let linkUrl = '';
  let linkLabel = 'Open Source';

  switch (signal.kind) {
    case 'fire':
      badge = 'NASA FIRMS · THERMAL HOTSPOT';
      title = `${signal.hotspot.frp.toFixed(1)} MW Fire Radiative Power`;
      coords = { lat: signal.hotspot.lat, lon: signal.hotspot.lon };
      rows = [
        { label: 'Acquisition Date', value: `${signal.hotspot.acqDate} ${signal.hotspot.acqTime} UTC` },
        { label: 'Confidence', value: `${signal.hotspot.confidence}%` },
        { label: 'Coordinates', value: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°` },
      ];
      linkUrl = `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${coords.lon.toFixed(2)},${coords.lat.toFixed(2)},8z`;
      linkLabel = 'Open in NASA FIRMS';
      break;
    case 'maritime':
      badge = `${signal.event.source} · ${signal.event.type.toUpperCase()}`;
      title = signal.event.vesselName;
      coords = { lat: signal.event.lat, lon: signal.event.lon };
      rows = [
        { label: 'Source', value: 'Open Waters AIS (Tanker 80–89)' },
        ...(signal.event.sog !== null ? [{ label: 'Speed', value: `${signal.event.sog} knots` }] : []),
        ...(signal.event.heading !== null ? [{ label: 'Heading', value: `${Math.round(signal.event.heading)}°` }] : []),
        ...(signal.event.destination ? [{ label: 'Destination', value: signal.event.destination }] : []),
        ...(signal.event.flag ? [{ label: 'Flag', value: signal.event.flag }] : []),
        { label: 'Coordinates', value: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°` },
      ];
      linkUrl =
        signal.event.source === 'AIS'
          ? `https://www.marinetraffic.com/en/ais/home/centerx:${coords.lon.toFixed(2)}/centery:${coords.lat.toFixed(2)}/zoom:9`
          : 'https://globalfishingwatch.org/map';
      linkLabel =
        signal.event.source === 'AIS' ? 'View Vessel Area' : 'Open Global Fishing Watch';
      break;
    case 'country-energy': {
      const s = signal.stats;
      badge = `EIA INTERNATIONAL · ${s?.period ?? 'LATEST'}`;
      title = `${signal.countryName}${signal.iso3 ? ` (${signal.iso3})` : ''}`;
      const fmtTbpd = (v: number | null | undefined) =>
        v !== null && v !== undefined
          ? `${v.toLocaleString()} TBPD (${(v / 1000).toFixed(2)} mb/d)`
          : 'No data';
      const fmtBcf = (v: number | null | undefined) =>
        v !== null && v !== undefined
          ? `${v.toLocaleString()} BCF/yr`
          : 'No data';
      const prod = s?.totalLiquidsProductionTbpd ?? s?.oilProductionTbpd;
      const cons = s?.oilConsumptionTbpd;
      const diff =
        prod !== null && prod !== undefined && cons !== null && cons !== undefined
          ? prod - cons
          : null;
      const diffLabel =
        diff === null
          ? 'No data'
          : `${diff >= 0 ? '+' : ''}${(diff / 1000).toFixed(2)} mb/d (${diff >= 0 ? 'Surplus' : 'Net Import'})`;
      rows = [
        { label: 'Total Liquids Prod.', value: fmtTbpd(s?.totalLiquidsProductionTbpd) },
        { label: 'Total Liquids Cons.', value: fmtTbpd(s?.oilConsumptionTbpd) },
        { label: 'Liquids Discrepancy', value: diffLabel },
        { label: 'Crude Oil Prod.', value: fmtTbpd(s?.oilProductionTbpd) },
        { label: 'Dry Gas Production', value: fmtBcf(s?.gasProductionBcf) },
        { label: 'Dry Gas Consumption', value: fmtBcf(s?.gasConsumptionBcf) },
      ];
      linkUrl = 'https://www.eia.gov/international/data/world';
      linkLabel = 'EIA International';
      break;
    }
    case 'basin':
      badge = `OIL & GAS BASIN · ${signal.basin.primaryType.toUpperCase()}`;
      title = `${signal.basin.name} (${signal.basin.country})`;
      coords = { lat: signal.basin.lat, lon: signal.basin.lon };
      rows = [
        ...(signal.basin.oilProductionMbpd !== undefined
          ? [{ label: 'Est. Oil Output', value: `~${signal.basin.oilProductionMbpd} mb/d` }]
          : []),
        ...(signal.basin.gasProductionBcfd !== undefined
          ? [{ label: 'Est. Gas Output', value: `~${signal.basin.gasProductionBcfd} Bcf/d` }]
          : []),
        { label: 'Overview', value: signal.basin.notes },
      ];
      linkUrl = 'https://www.eia.gov/petroleum/drilling/';
      linkLabel = 'EIA Drilling Info';
      break;
    case 'energy-hub':
      badge = signal.hub.kind.replace('-', ' ').toUpperCase();
      title = `${signal.hub.name} (${signal.hub.country})`;
      coords = { lat: signal.hub.lat, lon: signal.hub.lon };
      rows = [
        { label: 'Role', value: signal.hub.role },
        ...(signal.hub.liquidsThroughput
          ? [{ label: 'Daily Liquids / Gas', value: signal.hub.liquidsThroughput }]
          : []),
        ...(signal.hub.vesselsPerDay
          ? [{ label: 'Daily Tanker Traffic', value: signal.hub.vesselsPerDay }]
          : []),
        ...(signal.hub.background
          ? [{ label: 'Background', value: signal.hub.background }]
          : []),
        { label: 'Coordinates', value: `${coords.lat.toFixed(2)}°, ${coords.lon.toFixed(2)}°` },
      ];
      linkUrl = 'https://www.eia.gov/';
      linkLabel = 'EIA Portal';
      break;
    case 'shipping-lane':
      badge =
        signal.lane.cargoKind === 'lng'
          ? 'LNG SHIPPING CORRIDOR'
          : 'CRUDE & PRODUCTS CORRIDOR';
      title = signal.lane.name;
      coords = {
        lat: signal.lane.waypoints[Math.floor(signal.lane.waypoints.length / 2)][0],
        lon: signal.lane.waypoints[Math.floor(signal.lane.waypoints.length / 2)][1],
      };
      rows = [
        { label: 'Est. Daily Transit', value: signal.lane.dailyVolume },
        { label: 'Origin', value: signal.lane.origin },
        { label: 'Destination', value: signal.lane.destination },
        { label: 'Chokepoints', value: signal.lane.chokepoints },
        { label: 'Overview', value: signal.lane.notes },
      ];
      linkUrl = 'https://www.eia.gov/international/analysis/special-topics/World_Oil_Transit_Chokepoints';
      linkLabel = 'EIA Chokepoints';
      break;
    case 'weather-hub':
      badge = 'OPEN-METEO · COMMODITY HUB';
      title = `${signal.hub.name} (${signal.hub.commodityFocus})`;
      coords = { lat: signal.hub.lat, lon: signal.hub.lon };
      rows = [
        { label: 'Temperature', value: `${signal.hub.tempC} °C` },
        { label: 'Wind Speed', value: `${signal.hub.windKmh} km/h` },
        { label: 'Precipitation', value: `${signal.hub.precipMm} mm` },
      ];
      linkUrl = 'https://open-meteo.com/';
      linkLabel = 'Open-Meteo';
      break;
    case 'river-gauge':
      badge = 'HYDROLOGY · RIVER GAUGE';
      title = signal.gauge.name;
      coords = { lat: signal.gauge.lat, lon: signal.gauge.lon };
      rows = [
        { label: 'Waterway', value: signal.gauge.river },
        { label: 'Current Stage', value: `${signal.gauge.value} ${signal.gauge.unit}` },
        { label: 'Coordinates', value: `${coords.lat.toFixed(4)}°, ${coords.lon.toFixed(4)}°` },
      ];
      linkUrl = signal.gauge.id === 'rhine-kaub' ? 'https://www.pegelonline.wsv.de/' : 'https://waterdata.usgs.gov/nwis';
      linkLabel = 'Gauge Portal';
      break;
    case 'storm':
      badge = 'NOAA NHC · ACTIVE SYSTEM';
      title = `${signal.storm.classification} ${signal.storm.name}`;
      coords = { lat: signal.storm.lat, lon: signal.storm.lon };
      rows = [
        { label: 'Max Sustained Wind', value: `${signal.storm.windMph} mph` },
        { label: 'Coordinates', value: `${coords.lat.toFixed(2)}°, ${coords.lon.toFixed(2)}°` },
      ];
      linkUrl = 'https://www.nhc.noaa.gov/';
      linkLabel = 'NOAA Hurricane Center';
      break;
  }

  return (
    <aside className="pointer-events-auto flex w-full flex-col overflow-hidden rounded-xl border border-white/12 bg-[#16191d]/92 shadow-2xl backdrop-blur-xl">
      <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3.5">
        <div className="min-w-0">
          <span className="font-mono-tech text-[10px] tracking-wider text-blue-400 uppercase">
            {badge}
          </span>
          <h2 className="mt-1 text-sm font-semibold text-zinc-100">{title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close layer detail"
          className="rounded-md p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2.5 px-4 py-3.5">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 border-b border-white/6 pb-2 text-xs last:border-none last:pb-0"
          >
            <span className="text-zinc-400">{row.label}</span>
            <span className="font-mono-tech text-[11px] text-zinc-100">
              {row.value}
            </span>
          </div>
        ))}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={() => onFocusLocation(coords.lat, coords.lon)}
            className="inline-flex items-center gap-1 text-[11px] text-zinc-400 transition hover:text-zinc-100"
          >
            <MapPin className="h-3.5 w-3.5" />
            Center on Globe
          </button>

          <a
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-400 transition hover:text-blue-300"
          >
            {linkLabel}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </aside>
  );
}
