import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchFirmsLayer,
  fetchMaritimeLayer,
  fetchMaritimeStatus,
  fetchOilGasLayer,
  fetchRecentNews,
  fetchRegionSummary,
  fetchWeatherLayer,
  triggerFeedRefresh,
} from './api/newsApi';
import { ControlsHint } from './components/ControlsHint';
import {
  GlobeCanvas,
  type BorderLod,
  type InteractionMode,
} from './components/GlobeCanvas';
import { MaritimeLoadingOverlay } from './components/MaritimeLoadingOverlay';
import { RegionNewsPanel } from './components/RegionNewsPanel';
import { TodayNewsCycleChart } from './components/TodayNewsCycleChart';
import { TopBar } from './components/TopBar';
import type {
  BoundingBox,
  FirmsLayerResponse,
  LayerSignalDetail,
  MaritimeLayerResponse,
  MaritimeStatusResponse,
  NewsCategory,
  NewsItem,
  OilGasLayerResponse,
  OilGasMetricMode,
  RegionSummaryResponse,
  WeatherLayerResponse,
} from './types/news';

export function App() {
  const [items, setItems] = useState<NewsItem[]>([]);
  const [dataMode, setDataMode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    NewsCategory | 'all'
  >('all');

  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>('orbit');
  const [borderLod, setBorderLod] = useState<BorderLod>('country');

  const [selectedBounds, setSelectedBounds] = useState<BoundingBox | null>(
    null,
  );
  const [selectedCluster, setSelectedCluster] = useState<NewsItem[] | null>(
    null,
  );
  const [activeHourBucket, setActiveHourBucket] = useState<{
    index: number;
    label: string;
  } | null>(null);
  const [selectedItem, setSelectedItem] = useState<NewsItem | null>(null);
  const [selectedLayerSignal, setSelectedLayerSignal] =
    useState<LayerSignalDetail | null>(null);
  const [regionSummary, setRegionSummary] =
    useState<RegionSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  const [showNewsLayer, setShowNewsLayer] = useState(true);
  const [showWeatherLayer, setShowWeatherLayer] = useState(false);
  const [weatherLayer, setWeatherLayer] = useState<WeatherLayerResponse | null>(
    null,
  );
  const [showFirmsLayer, setShowFirmsLayer] = useState(false);
  const [firmsLayer, setFirmsLayer] = useState<FirmsLayerResponse | null>(null);
  const [showMaritimeLayer, setShowMaritimeLayer] = useState(true);
  const [maritimeLayer, setMaritimeLayer] =
    useState<MaritimeLayerResponse | null>(null);
  const [maritimeStatus, setMaritimeStatus] =
    useState<MaritimeStatusResponse | null>(null);
  const [showMaritimeOverlay, setShowMaritimeOverlay] = useState(false);
  const [showIntroSplash, setShowIntroSplash] = useState(true);
  const [showOilGasLayer, setShowOilGasLayer] = useState(true);
  const [oilGasLayer, setOilGasLayer] = useState<OilGasLayerResponse | null>(
    null,
  );
  const [oilGasMetricMode, setOilGasMetricMode] =
    useState<OilGasMetricMode>('production');

  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lon: number;
    distance?: number;
    seq: number;
  } | null>(null);
  const focusSeqRef = useRef(0);

  // Load 7-day news pings whenever search/category filters change
  useEffect(() => {
    let cancelled = false;
    let warmupTimer: number | undefined;

    const timer = window.setTimeout(() => {
      fetchRecentNews({
        days: 7,
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        search: searchQuery.trim() || undefined,
      })
        .then((res) => {
          if (cancelled) return;
          setItems(res.items);
          setDataMode(res.dataMode);
          setError(null);

          // If backend just started and initial ingestion is still populating SQLite, re-poll shortly
          if (
            res.items.length === 0 &&
            selectedCategory === 'all' &&
            !searchQuery.trim()
          ) {
            warmupTimer = window.setTimeout(() => {
              if (!cancelled) setReloadTick((t) => t + 1);
            }, 3500);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to reach backend API on port 3001',
          );
        });
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (warmupTimer !== undefined) window.clearTimeout(warmupTimer);
    };
  }, [searchQuery, selectedCategory, reloadTick]);

  // Automatically poll for updated news snapshots every 5 minutes without requiring a browser refresh
  useEffect(() => {
    const refreshSilently = () => {
      if (document.visibilityState !== 'visible') return;
      if (import.meta.env.VITE_STATIC_MODE === 'true') {
        triggerFeedRefresh()
          .catch(() => {})
          .finally(() => setReloadTick((t) => t + 1));
      } else {
        setReloadTick((t) => t + 1);
      }
    };

    const intervalId = window.setInterval(refreshSilently, 5 * 60 * 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Lazy-load weather overlay when toggled on
  useEffect(() => {
    if (!showWeatherLayer || weatherLayer) return;
    let cancelled = false;
    fetchWeatherLayer()
      .then((res) => {
        if (!cancelled) setWeatherLayer(res);
      })
      .catch((err) => console.error('Weather layer error:', err));
    return () => {
      cancelled = true;
    };
  }, [showWeatherLayer, weatherLayer]);

  // Lazy-load NASA FIRMS thermal hotspots when toggled on
  useEffect(() => {
    if (!showFirmsLayer || firmsLayer) return;
    let cancelled = false;
    fetchFirmsLayer()
      .then((res) => {
        if (!cancelled) setFirmsLayer(res);
      })
      .catch((err) => console.error('FIRMS layer error:', err));
    return () => {
      cancelled = true;
    };
  }, [showFirmsLayer, firmsLayer]);

  useEffect(() => {
    const t = window.setTimeout(() => setShowIntroSplash(false), 2000);
    return () => window.clearTimeout(t);
  }, []);

  // Lazy-load Open Waters AIS maritime layer across all global ocean tiles (1h cache + progressive updates)
  useEffect(() => {
    if (!showMaritimeLayer || maritimeLayer) return;
    let cancelled = false;
    let pollTimer: number | undefined;
    let knownCount = 0;

    const pollStatus = () => {
      fetchMaritimeStatus(knownCount)
        .then((st) => {
          if (cancelled) return;
          setMaritimeStatus(st);

          if (st.events && st.events.length > 0) {
            knownCount = st.events.length;
            setMaritimeLayer({
              configured: true,
              fetchedAt: st.fetchedAt,
              events: st.events,
            });
          }

          if (!st.loading) {
            if (!st.errorMessage) {
              setShowMaritimeOverlay(false);
            }
          } else {
            pollTimer = window.setTimeout(pollStatus, 400);
          }
        })
        .catch((err) => {
          if (cancelled) return;
          setMaritimeStatus((prev) => ({
            loading: false,
            completedBoxes: prev?.completedBoxes ?? 0,
            totalBoxes: prev?.totalBoxes ?? 436,
            currentCorridor: '',
            shipsLoaded: prev?.shipsLoaded ?? 0,
            rateLimited: false,
            errorMessage:
              err instanceof Error ? err.message : 'Failed to fetch AIS status',
            fetchedAt: null,
            events: [],
          }));
        });
    };

    fetchMaritimeLayer()
      .then((res) => {
        if (cancelled) return;
        if (res.cached && !res.loading) {
          setMaritimeLayer(res);
          setShowMaritimeOverlay(false);
        } else {
          if (res.events.length > 0) {
            knownCount = res.events.length;
            setMaritimeLayer(res);
          }
          setShowMaritimeOverlay(true);
          setMaritimeStatus({
            loading: true,
            completedBoxes: res.corridorsQueried ?? 0,
            totalBoxes: res.totalBoxes ?? 436,
            currentCorridor: 'Sweeping global shipping lanes…',
            shipsLoaded: res.events.length,
            rateLimited: false,
            errorMessage: null,
            fetchedAt: null,
          });
          pollTimer = window.setTimeout(pollStatus, 400);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setShowMaritimeOverlay(true);
        setMaritimeStatus({
          loading: false,
          completedBoxes: 0,
          totalBoxes: 37,
          currentCorridor: '',
          shipsLoaded: 0,
          rateLimited: false,
          errorMessage:
            err instanceof Error ? err.message : 'Failed to reach AIS API',
          fetchedAt: null,
          events: [],
        });
      });

    return () => {
      cancelled = true;
      if (pollTimer !== undefined) window.clearTimeout(pollTimer);
    };
  }, [showMaritimeLayer, maritimeLayer]);

  // Lazy-load Oil & Gas production/consumption, basins & ports layer when toggled on
  useEffect(() => {
    if (!showOilGasLayer || oilGasLayer) return;
    let cancelled = false;
    fetchOilGasLayer()
      .then((res) => {
        if (!cancelled) setOilGasLayer(res);
      })
      .catch((err) => console.error('Oil & Gas layer error:', err));
    return () => {
      cancelled = true;
    };
  }, [showOilGasLayer, oilGasLayer]);

  // Refresh region summary when bounds, cluster, or active filters change
  useEffect(() => {
    if (!selectedBounds && !selectedCluster) {
      setRegionSummary(null);
      return;
    }

    let cancelled = false;
    setSummaryLoading(true);

    fetchRegionSummary({
      bounds: selectedBounds ?? undefined,
      ids: selectedCluster ? selectedCluster.map((i) => i.id) : undefined,
      days: 7,
      category: selectedCategory === 'all' ? undefined : selectedCategory,
      search: searchQuery.trim() || undefined,
    })
      .then((res) => {
        if (cancelled) return;
        setRegionSummary(res);
      })
      .catch((err) => {
        console.error('Region summary error:', err);
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedBounds, selectedCluster, selectedCategory, searchQuery]);

  // Keyboard shortcuts: S = Select Area, O = Orbit, Esc = Clear selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (e.key === 's' || e.key === 'S') {
        setInteractionMode('select');
      } else if (e.key === 'o' || e.key === 'O') {
        setInteractionMode('orbit');
      } else if (e.key === 'Escape') {
        setSelectedBounds(null);
        setSelectedCluster(null);
        setActiveHourBucket(null);
        setSelectedItem(null);
        setSelectedLayerSignal(null);
        setRegionSummary(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectArea = useCallback((bounds: BoundingBox) => {
    setSelectedItem(null);
    setSelectedLayerSignal(null);
    setSelectedCluster(null);
    setActiveHourBucket(null);
    setSelectedBounds(bounds);
  }, []);

  const handleSelectPings = useCallback((clickedItems: NewsItem[]) => {
    if (clickedItems.length === 0) return;

    setSelectedBounds(null);
    setSelectedLayerSignal(null);
    setActiveHourBucket(null);
    setRegionSummary(null);

    if (clickedItems.length === 1) {
      const single = clickedItems[0];
      setSelectedCluster(null);
      setSelectedItem(single);
      focusSeqRef.current += 1;
      setFocusTarget({
        lat: single.location.lat,
        lon: single.location.lon,
        distance: 1.75,
        seq: focusSeqRef.current,
      });
      return;
    }

    setSelectedItem(null);
    setSelectedCluster(clickedItems);
    const lead = clickedItems[0];
    focusSeqRef.current += 1;
    setFocusTarget({
      lat: lead.location.lat,
      lon: lead.location.lon,
      distance: 1.85,
      seq: focusSeqRef.current,
    });
  }, []);

  const handleSelectHourBucket = useCallback(
    (bucketIndex: number, label: string, bucketItems: NewsItem[]) => {
      if (activeHourBucket?.index === bucketIndex) {
        setSelectedCluster(null);
        setActiveHourBucket(null);
        setRegionSummary(null);
        return;
      }
      if (bucketItems.length === 0) return;
      const sorted = [...bucketItems].sort(
        (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
      );
      setSelectedBounds(null);
      setSelectedItem(null);
      setRegionSummary(null);
      setActiveHourBucket({ index: bucketIndex, label });
      setSelectedCluster(sorted);
    },
    [activeHourBucket],
  );

  const handleSelectLayerSignal = useCallback((signal: LayerSignalDetail) => {
    setSelectedBounds(null);
    setSelectedCluster(null);
    setActiveHourBucket(null);
    setSelectedItem(null);
    setRegionSummary(null);
    setSelectedLayerSignal(signal);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedBounds(null);
    setSelectedCluster(null);
    setActiveHourBucket(null);
    setSelectedItem(null);
    setSelectedLayerSignal(null);
    setRegionSummary(null);
  }, []);

  const handleResetView = useCallback(() => {
    focusSeqRef.current += 1;
    setFocusTarget({
      lat: 24,
      lon: -22,
      distance: 2.75,
      seq: focusSeqRef.current,
    });
  }, []);

  const handleFocusLocation = useCallback((lat: number, lon: number) => {
    focusSeqRef.current += 1;
    setFocusTarget({
      lat,
      lon,
      distance: 1.65,
      seq: focusSeqRef.current,
    });
  }, []);

  const handleRefresh = useCallback(() => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    triggerFeedRefresh()
      .then(() => {
        setReloadTick((t) => t + 1);
      })
      .catch((err) => {
        console.error('Manual refresh failed:', err);
      })
      .finally(() => {
        setIsRefreshing(false);
      });
  }, [isRefreshing]);

  const selectedItemIds = selectedCluster
    ? selectedCluster.map((i) => i.id)
    : selectedItem
      ? [selectedItem.id]
      : [];

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#111315]">
      <GlobeCanvas
        items={items}
        selectedBounds={selectedBounds}
        selectedItemIds={selectedItemIds}
        interactionMode={interactionMode}
        focusTarget={focusTarget}
        showNewsLayer={showNewsLayer}
        showWeatherLayer={showWeatherLayer}
        weatherLayer={weatherLayer}
        showFirmsLayer={showFirmsLayer}
        firmsLayer={firmsLayer}
        showMaritimeLayer={showMaritimeLayer}
        maritimeLayer={maritimeLayer}
        showOilGasLayer={showOilGasLayer}
        oilGasLayer={oilGasLayer}
        oilGasMetricMode={oilGasMetricMode}
        onSelectArea={handleSelectArea}
        onSelectPings={handleSelectPings}
        onSelectLayerSignal={handleSelectLayerSignal}
        onBorderLodChange={setBorderLod}
      />

      <TopBar
        totalPings={items.length}
        showNewsLayer={showNewsLayer}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onCategoryChange={setSelectedCategory}
        dataMode={dataMode}
        isRefreshing={isRefreshing}
        onRefresh={handleRefresh}
      />

      <ControlsHint
        interactionMode={interactionMode}
        onModeChange={setInteractionMode}
        borderLod={borderLod}
        hasSelection={Boolean(
          selectedBounds || selectedCluster || selectedItem || selectedLayerSignal,
        )}
        showNewsLayer={showNewsLayer}
        onToggleNewsLayer={() => setShowNewsLayer((v) => !v)}
        showWeatherLayer={showWeatherLayer}
        onToggleWeatherLayer={() => setShowWeatherLayer((v) => !v)}
        showFirmsLayer={showFirmsLayer}
        onToggleFirmsLayer={() => setShowFirmsLayer((v) => !v)}
        showMaritimeLayer={showMaritimeLayer}
        onToggleMaritimeLayer={() => setShowMaritimeLayer((v) => !v)}
        showOilGasLayer={showOilGasLayer}
        onToggleOilGasLayer={() => setShowOilGasLayer((v) => !v)}
        oilGasMetricMode={oilGasMetricMode}
        onOilGasMetricModeChange={setOilGasMetricMode}
        onClearSelection={handleClearSelection}
        onResetView={handleResetView}
      />

      {/* Right-hand HUD stack: 24h cycle article list on top-right; detail panel docks directly below */}
      <div className="pointer-events-none fixed top-[68px] right-4 bottom-4 z-30 flex w-[380px] max-w-[calc(100vw-2rem)] flex-col gap-2.5">
        <TodayNewsCycleChart
          items={items}
          activeHourIndex={activeHourBucket?.index ?? null}
          hasDetailPanelOpen={Boolean(
            selectedBounds || selectedCluster || selectedItem || selectedLayerSignal,
          )}
          onSelectHourBucket={handleSelectHourBucket}
          onSelectArticle={(article) => handleSelectPings([article])}
        />

        <RegionNewsPanel
          selectedBounds={selectedBounds}
          selectedCluster={selectedCluster}
          clusterTitle={activeHourBucket?.label ?? null}
          regionSummary={regionSummary}
          selectedItem={selectedItem}
          selectedLayerSignal={selectedLayerSignal}
          loading={summaryLoading}
          onClose={handleClearSelection}
          onFocusLocation={handleFocusLocation}
        />
      </div>

      <MaritimeLoadingOverlay
        status={
          maritimeStatus ?? {
            loading: true,
            completedBoxes: maritimeLayer ? 473 : 0,
            totalBoxes: 473,
            currentCorridor: 'Initializing crudeflowlines.energy…',
            shipsLoaded: maritimeLayer?.events.length ?? 0,
            rateLimited: false,
            errorMessage: null,
            fetchedAt: maritimeLayer?.fetchedAt ?? null,
          }
        }
        visible={showIntroSplash || showMaritimeOverlay}
        onDismissError={() => setShowMaritimeOverlay(false)}
      />

      {error && (
        <div className="fixed bottom-4 right-4 z-40 rounded-lg border border-red-400/30 bg-[#1b1618]/95 px-3.5 py-2 text-xs text-red-200 shadow-lg backdrop-blur-md">
          Backend disconnected: {error}. Start with{' '}
          <code className="font-mono-tech text-red-100">npm run dev:backend</code>
        </div>
      )}
    </main>
  );
}

export default App;
