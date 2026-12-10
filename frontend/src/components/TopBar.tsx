import { Info, RefreshCw, Search, X } from 'lucide-react';
import { useState } from 'react';
import type { NewsCategory } from '../types/news';
import { CATEGORY_COLORS } from '../utils/categoryColors';

interface TopBarProps {
  totalPings: number;
  showNewsLayer: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: NewsCategory | 'all';
  onCategoryChange: (category: NewsCategory | 'all') => void;
  dataMode: string | null;
  isRefreshing: boolean;
  onRefresh: () => void;
}

const CATEGORIES: Array<{ value: NewsCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'commodities', label: 'Commodities' },
  { value: 'geopolitics', label: 'Geopolitics' },
  { value: 'economy', label: 'Economy' },
  { value: 'conflict', label: 'Conflict' },
  { value: 'climate', label: 'Climate' },
  { value: 'technology', label: 'Tech' },
  { value: 'society', label: 'Society' },
  { value: 'health', label: 'Health' },
];

export function TopBar({
  totalPings,
  showNewsLayer,
  searchQuery,
  onSearchChange,
  selectedCategory,
  onCategoryChange,
  dataMode,
  isRefreshing,
  onRefresh,
}: TopBarProps) {
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex flex-wrap items-start justify-between gap-3 p-4">
      {/* Brand + live 7-day indicator + expandable Data Sources & Caveats */}
      <div className="pointer-events-auto relative">
        <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-[#181b1f]/85 px-3.5 py-2 shadow-lg backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.75)]" />
          <h1 className="text-xs font-semibold tracking-[0.12em] text-zinc-100">
            crudeflowlines.energy
          </h1>
          <span className="h-3.5 w-px bg-white/10" />
          <span className="font-mono-tech text-[11px] text-zinc-400">
            7D · {totalPings} {totalPings === 1 ? 'PING' : 'PINGS'}
          </span>
          {dataMode === 'live-rss-gdelt' ? (
            <span
              title="Live RSS feeds + GDELT DOC 2.0 geolocated offline via GeoNames"
              className="rounded border border-blue-400/25 bg-blue-500/10 px-1.5 py-0.5 font-mono-tech text-[10px] text-blue-300"
            >
              LIVE
            </span>
          ) : dataMode === 'sample-seeded' ? (
            <span
              title="Displaying seeded sample feed"
              className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono-tech text-[10px] text-zinc-400"
            >
              SEEDED
            </span>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh RSS & GDELT feeds"
            aria-label="Refresh feeds"
            className="rounded p-1 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-blue-400' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            title="Data sources & caveats"
            aria-label="Data sources and caveats"
            aria-expanded={infoOpen}
            className={`rounded p-1 transition ${
              infoOpen
                ? 'bg-white/15 text-zinc-100'
                : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-100'
            }`}
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>

        {infoOpen && (
          <div className="absolute top-full left-0 z-50 mt-2 max-h-[calc(100vh-295px)] min-h-[160px] w-[390px] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-white/10 bg-[#181b1f]/95 p-4 text-xs text-zinc-300 shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-zinc-100 uppercase">
                Data Sources &amp; Caveats
              </span>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Close data info"
                className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-3 leading-relaxed">
              <div>
                <h2 className="mb-1 font-mono-tech text-[10px] tracking-wider text-zinc-400 uppercase">
                  Data Sources
                </h2>
                <ul className="space-y-1.5 text-[11px] text-zinc-300">
                  <li>
                    <span className="font-medium text-amber-300">Oil &amp; Gas:</span>{' '}
                    U.S. EIA International Energy Data (annual country liquids/gas
                    production &amp; consumption) plus 44 reference basins and 48
                    major energy ports/hubs.
                  </li>
                  <li>
                    <span className="font-medium text-cyan-300">Maritime AIS:</span>{' '}
                    Open Waters public AIS feed (oil &amp; LNG tankers, vessel
                    types 80–89) overlaid with major oceanic crude &amp; LNG transit
                    corridors.
                  </li>
                  <li>
                    <span className="font-medium text-blue-300">News &amp; Events:</span>{' '}
                    Public RSS feeds and GDELT DOC 2.0 geolocated offline via
                    GeoNames.
                  </li>
                  <li>
                    <span className="font-medium text-emerald-300">Weather, Water &amp; Fires:</span>{' '}
                    NOAA NWS severe alerts, NOAA NHC storms, Open-Meteo hub
                    conditions, USGS/PEGELONLINE river gauges, and NASA FIRMS
                    thermal anomalies.
                  </li>
                </ul>
              </div>

              <div className="border-t border-white/10 pt-2.5">
                <h2 className="mb-1 font-mono-tech text-[10px] tracking-wider text-zinc-400 uppercase">
                  Caveats &amp; Coverage Notes
                </h2>
                <ul className="space-y-1.5 text-[11px] text-zinc-400">
                  <li>
                    <span className="font-medium text-zinc-200">
                      Why are few ships shown in the middle of the Atlantic/Pacific or Chinese ports?
                    </span>{' '}
                    Free AIS feeds rely on <span className="text-zinc-200">terrestrial shore-based VHF antennas</span>,
                    which only reach ~40–60 nm from coastlines, islands (e.g., Azores,
                    Cape Verde, Hawaii), and navigable rivers (such as Argentina’s
                    Paraná River). Additionally, mainland China stopped sharing
                    coastal AIS data with public international aggregators in 2021
                    (under PIPL), so ports like Qingdao and Ningbo–Zhoushan show
                    little or no free terrestrial tanker traffic. Live open-ocean
                    and China-coast tracking requires commercial Satellite AIS;
                    clickable dashed cyan/amber arcs show major crude &amp; LNG
                    corridors and estimated daily transit volumes instead.
                  </li>
                  <li>
                    <span className="font-medium text-zinc-200">
                      Regional AIS Dark Spots (Red Sea, West Africa, Black Sea, Persian Gulf):
                    </span>{' '}
                    Free terrestrial networks have very few volunteer shore
                    receivers along the <span className="text-zinc-200">Red Sea</span>,{' '}
                    <span className="text-zinc-200">West/Central Africa</span>, and
                    parts of the <span className="text-zinc-200">Black Sea</span>. In
                    addition, vessels transiting the Red Sea / Bab el-Mandeb
                    (security risks &amp; Cape diversions), Black Sea (GPS
                    jamming), or sanctioned trades frequently switch off AIS
                    transponders (“going dark”), leaving busy energy waterways
                    looking artificially quiet.
                  </li>
                  <li>
                    <span className="font-medium text-zinc-200">Update Cadence:</span>{' '}
                    News, weather, and fire snapshots refresh ~every 30 minutes; AIS
                    tanker positions refresh in staggered global chunks every ~2 hours
                    to respect free API limits.
                  </li>
                  <li>
                    <span className="font-medium text-zinc-200">Port Throughput:</span>{' '}
                    Daily barrel/LNG volumes and tanker call counts on port markers
                    are approximate industry reference ranges, not live port-authority
                    manifests.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Minimalist search & category filter */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter region, topic, source…"
            aria-label="Filter news"
            className="w-52 rounded-lg border border-white/10 bg-[#181b1f]/85 py-1.5 pr-7 pl-8 text-xs text-zinc-100 placeholder-zinc-500 backdrop-blur-md transition focus:border-blue-400/50 focus:outline-none sm:w-60"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 text-zinc-500 hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showNewsLayer && (
          <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-[#181b1f]/85 p-1 backdrop-blur-md lg:flex">
            {CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.value;
              const dotColor =
                cat.value === 'all' ? undefined : CATEGORY_COLORS[cat.value];
              return (
                <button
                  key={cat.value}
                  type="button"
                  onClick={() => onCategoryChange(cat.value)}
                  className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-zinc-200 text-zinc-950'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                  }`}
                >
                  {dotColor && (
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: dotColor }}
                    />
                  )}
                  {cat.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}
