import { RefreshCw, Search, X } from 'lucide-react';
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
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex flex-wrap items-center justify-between gap-3 p-4">
      {/* Brand + live 7-day indicator */}
      <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-white/10 bg-[#181b1f]/85 px-3.5 py-2 shadow-lg backdrop-blur-md">
        <span className="h-2 w-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.75)]" />
        <h1 className="text-xs font-semibold tracking-[0.12em] text-zinc-100">
          crudeflowlines.com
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
