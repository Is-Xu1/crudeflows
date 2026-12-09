import { ArrowUpRight, ChevronUp, Clock, MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { NewsCategory, NewsItem } from '../types/news';
import { CATEGORY_COLORS } from '../utils/categoryColors';
import { formatRelativeTime } from '../utils/geo';

interface TodayNewsCycleChartProps {
  items: NewsItem[];
  activeHourIndex: number | null;
  hasDetailPanelOpen: boolean;
  onSelectHourBucket: (
    bucketIndex: number,
    label: string,
    bucketItems: NewsItem[],
  ) => void;
  onSelectArticle: (item: NewsItem) => void;
}

const CATEGORY_ORDER: NewsCategory[] = [
  'commodities',
  'geopolitics',
  'conflict',
  'economy',
  'technology',
  'climate',
  'society',
  'health',
];

interface HourBucket {
  index: number;
  startMs: number;
  endMs: number;
  hourLabel: string;
  rangeLabel: string;
  items: NewsItem[];
  countsByCategory: Partial<Record<NewsCategory, number>>;
}

function formatHourShort(ms: number): string {
  return new Date(ms).toLocaleTimeString([], {
    hour: 'numeric',
    hour12: true,
  });
}

function formatHourCompact(ms: number): string {
  const d = new Date(ms);
  return `${d.getHours().toString().padStart(2, '0')}:00`;
}

export function TodayNewsCycleChart({
  items,
  activeHourIndex,
  hasDetailPanelOpen,
  onSelectHourBucket,
  onSelectArticle,
}: TodayNewsCycleChartProps) {
  const [collapsed, setCollapsed] = useState(false);

  const { buckets, items24h, maxBucketCount } = useMemo(() => {
    const now = new Date();
    const currentHourEnd = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      now.getHours() + 1,
      0,
      0,
      0,
    ).getTime();

    const start24h = currentHourEnd - 24 * 60 * 60 * 1000;

    const hourBuckets: HourBucket[] = Array.from({ length: 24 }, (_, idx) => {
      const bStart = start24h + idx * 60 * 60 * 1000;
      const bEnd = bStart + 60 * 60 * 1000;
      return {
        index: idx,
        startMs: bStart,
        endMs: bEnd,
        hourLabel: formatHourCompact(bStart),
        rangeLabel: `${formatHourShort(bStart)} – ${formatHourShort(bEnd)}`,
        items: [],
        countsByCategory: {},
      };
    });

    const recent24h: NewsItem[] = [];
    for (const item of items) {
      const ts = Date.parse(item.publishedAt);
      if (Number.isNaN(ts) || ts < start24h || ts >= currentHourEnd) {
        continue;
      }
      recent24h.push(item);
      const bucketIdx = Math.min(
        23,
        Math.max(0, Math.floor((ts - start24h) / (60 * 60 * 1000))),
      );
      const bucket = hourBuckets[bucketIdx];
      bucket.items.push(item);
      bucket.countsByCategory[item.category] =
        (bucket.countsByCategory[item.category] ?? 0) + 1;
    }

    recent24h.sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );

    let maxCount = 0;
    for (const b of hourBuckets) {
      if (b.items.length > maxCount) {
        maxCount = b.items.length;
      }
    }

    return {
      buckets: hourBuckets,
      items24h: recent24h,
      maxBucketCount: Math.max(1, maxCount),
    };
  }, [items]);

  // Compact small pill button when collapsed
  if (collapsed) {
    return (
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          aria-label="Open today's 24h news list"
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-[#16191d]/90 px-2.5 py-1 text-[10px] font-medium text-zinc-200 shadow-lg backdrop-blur-md transition hover:border-white/25 hover:text-white"
        >
          <Clock className="h-3 w-3 text-blue-400" />
          <span className="font-mono-tech uppercase tracking-wider">
            Today · {items24h.length}
          </span>
        </button>
      </div>
    );
  }

  return (
    <section
      aria-label="Today's 24-hour news cycle"
      className="pointer-events-auto flex w-full flex-col overflow-hidden rounded-xl border border-white/12 bg-[#16191d]/92 shadow-xl backdrop-blur-xl"
    >
      {/* Compact header with small collapse button */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Clock className="h-3 w-3 text-blue-400" />
          <h2 className="font-mono-tech text-[10px] font-medium tracking-[0.12em] text-zinc-200 uppercase">
            Today · Last 24h
          </h2>
          <span className="font-mono-tech text-[10px] text-zinc-500">
            ({items24h.length})
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label="Minimize 24h news list"
          title="Minimize"
          className="inline-flex h-5 w-5 items-center justify-center rounded border border-white/10 bg-white/5 text-zinc-400 transition hover:bg-white/10 hover:text-zinc-100"
        >
          <ChevronUp className="h-3 w-3" />
        </button>
      </div>

      {/* Slim 24-hour cycle activity bar strip */}
      <div className="border-b border-white/8 px-3 pt-2 pb-1.5">
        <div className="flex h-6 items-end gap-[2px]">
          {buckets.map((bucket) => {
            const count = bucket.items.length;
            const isActive = activeHourIndex === bucket.index;
            const heightPct =
              count === 0 ? 0 : Math.max(14, (count / maxBucketCount) * 100);

            return (
              <button
                key={bucket.index}
                type="button"
                disabled={count === 0}
                onClick={() =>
                  onSelectHourBucket(
                    bucket.index,
                    bucket.rangeLabel,
                    bucket.items,
                  )
                }
                title={`${bucket.rangeLabel}: ${count} ${count === 1 ? 'article' : 'articles'}`}
                className={`flex h-full flex-1 flex-col justify-end rounded-t-[2px] transition ${
                  count > 0 ? 'cursor-pointer hover:bg-white/8' : 'cursor-default'
                } ${isActive ? 'ring-1 ring-blue-400/60' : ''}`}
              >
                {count === 0 ? (
                  <span className="h-[1px] w-full bg-white/10" />
                ) : (
                  <div
                    className="flex w-full flex-col-reverse overflow-hidden rounded-t-[1px]"
                    style={{ height: `${heightPct}%` }}
                  >
                    {CATEGORY_ORDER.map((cat) => {
                      const catCount = bucket.countsByCategory[cat] ?? 0;
                      if (catCount === 0) return null;
                      return (
                        <span
                          key={cat}
                          style={{
                            height: `${(catCount / count) * 100}%`,
                            backgroundColor: CATEGORY_COLORS[cat],
                            opacity: isActive ? 1 : 0.82,
                          }}
                          className="w-full"
                        />
                      );
                    })}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-1 flex items-center justify-between font-mono-tech text-[9px] text-zinc-500">
          <span>{buckets[0]?.hourLabel}</span>
          <span>{buckets[12]?.hourLabel}</span>
          <span className="text-zinc-300">Now</span>
        </div>
      </div>

      {/* Scrollable list of articles from the last 24 hours */}
      <div
        className={`overflow-y-auto px-2.5 py-2 ${
          hasDetailPanelOpen ? 'max-h-[180px]' : 'max-h-[320px]'
        }`}
      >
        {items24h.length === 0 ? (
          <p className="py-4 text-center text-[11px] text-zinc-500">
            No articles recorded in the last 24 hours.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {items24h.map((item) => (
              <li
                key={item.id}
                className="group rounded-lg border border-white/6 bg-[#1b1f24]/70 px-2.5 py-2 transition hover:border-white/16 hover:bg-[#21262d]/80"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectArticle(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: CATEGORY_COLORS[item.category],
                        }}
                      />
                      <span className="line-clamp-2 text-[11px] font-medium leading-snug text-zinc-100 group-hover:text-white">
                        {item.title}
                      </span>
                    </div>
                  </button>

                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open source article"
                    aria-label={`Open ${item.title}`}
                    className="mt-0.5 shrink-0 rounded p-0.5 text-zinc-500 transition hover:bg-white/10 hover:text-blue-300"
                  >
                    <ArrowUpRight className="h-3 w-3" />
                  </a>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2 pl-3 text-[10px] text-zinc-500">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="h-2.5 w-2.5 shrink-0" />
                    <span className="truncate">
                      {item.location.placeName}, {item.location.countryCode}
                    </span>
                    <span>·</span>
                    <span className="truncate text-zinc-400">
                      {item.sourceName}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono-tech text-[9px]">
                    {formatRelativeTime(item.publishedAt)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
