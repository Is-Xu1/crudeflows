import {
  Anchor,
  BoxSelect,
  CloudLightning,
  Flame,
  Fuel,
  Globe2,
  Newspaper,
  RotateCcw,
  X,
} from 'lucide-react';
import type { OilGasMetricMode } from '../types/news';
import {
  CHOROPLETH_RAMP_STOPS,
  DISCREPANCY_RAMP_STOPS,
} from '../utils/countryChoropleth';
import type { BorderLod, InteractionMode } from './GlobeCanvas';

interface ControlsHintProps {
  interactionMode: InteractionMode;
  onModeChange: (mode: InteractionMode) => void;
  borderLod: BorderLod;
  hasSelection: boolean;
  showNewsLayer: boolean;
  onToggleNewsLayer: () => void;
  showWeatherLayer: boolean;
  onToggleWeatherLayer: () => void;
  showFirmsLayer: boolean;
  onToggleFirmsLayer: () => void;
  showMaritimeLayer: boolean;
  onToggleMaritimeLayer: () => void;
  showOilGasLayer: boolean;
  onToggleOilGasLayer: () => void;
  oilGasMetricMode: OilGasMetricMode;
  onOilGasMetricModeChange: (mode: OilGasMetricMode) => void;
  onClearSelection: () => void;
  onResetView: () => void;
}

export function ControlsHint({
  interactionMode,
  onModeChange,
  borderLod,
  hasSelection,
  showNewsLayer,
  onToggleNewsLayer,
  showWeatherLayer,
  onToggleWeatherLayer,
  showFirmsLayer,
  onToggleFirmsLayer,
  showMaritimeLayer,
  onToggleMaritimeLayer,
  showOilGasLayer,
  onToggleOilGasLayer,
  oilGasMetricMode,
  onOilGasMetricModeChange,
  onClearSelection,
  onResetView,
}: ControlsHintProps) {
  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-30 flex flex-col gap-2">
      {/* Total Liquids Production / Consumption Choropleth Box (when Oil & Gas layer is active) */}
      {showOilGasLayer && (
        <div className="pointer-events-auto flex w-fit flex-col gap-2 rounded-lg border border-white/10 bg-[#181b1f]/90 p-2.5 shadow-lg backdrop-blur-md">
          <div className="flex items-center justify-between gap-3">
            <span className="font-mono-tech text-[10px] tracking-wider text-zinc-400 uppercase">
              Total Liquids
            </span>
            <div className="flex items-center gap-1 rounded-md border border-white/10 bg-[#111315]/80 p-0.5">
              <button
                type="button"
                onClick={() => onOilGasMetricModeChange('production')}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                  oilGasMetricMode === 'production'
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Production
              </button>
              <button
                type="button"
                onClick={() => onOilGasMetricModeChange('consumption')}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                  oilGasMetricMode === 'consumption'
                    ? 'bg-amber-500/25 text-amber-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Consumption
              </button>
              <button
                type="button"
                onClick={() => onOilGasMetricModeChange('discrepancy')}
                className={`rounded px-2 py-0.5 text-[10px] font-medium transition ${
                  oilGasMetricMode === 'discrepancy'
                    ? 'bg-cyan-500/25 text-cyan-300'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Discrepancy
              </button>
            </div>
          </div>

          <div className="flex w-full flex-col gap-1">
            <div
              className="h-2 w-full rounded-full border border-white/10"
              style={{
                background: `linear-gradient(to right, ${(oilGasMetricMode === 'discrepancy' ? DISCREPANCY_RAMP_STOPS : CHOROPLETH_RAMP_STOPS).join(', ')})`,
              }}
            />
            {oilGasMetricMode === 'discrepancy' ? (
              <>
                <div className="flex justify-between font-mono-tech text-[9px] text-zinc-500">
                  <span className="text-sky-400">-10+</span>
                  <span>-1.4</span>
                  <span>0</span>
                  <span>+1.4</span>
                  <span className="text-amber-400">+10+ mb/d</span>
                </div>
                <div className="flex justify-between font-mono-tech text-[8.5px] text-zinc-500">
                  <span className="text-sky-400/80">Net Importer</span>
                  <span className="text-amber-400/80">Net Exporter</span>
                </div>
              </>
            ) : (
              <div className="flex justify-between font-mono-tech text-[9px] text-zinc-500">
                <span>0</span>
                <span>0.4</span>
                <span>1.8</span>
                <span>6.5</span>
                <span>22+ mb/d</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Toggleable Globe Layers */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-[#181b1f]/88 p-1 shadow-lg backdrop-blur-md">
        <span className="px-2 font-mono-tech text-[10px] tracking-wider text-zinc-500 uppercase">
          Layers
        </span>

        <button
          type="button"
          onClick={onToggleNewsLayer}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            showNewsLayer
              ? 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Toggle 7-day news pings layer"
        >
          <Newspaper className="h-3 w-3" />
          News
        </button>

        <button
          type="button"
          onClick={onToggleWeatherLayer}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            showWeatherLayer
              ? 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Toggle NWS severe weather alerts, NHC storms, river gauges & Open-Meteo hubs"
        >
          <CloudLightning className="h-3 w-3" />
          Weather
        </button>

        <button
          type="button"
          onClick={onToggleFirmsLayer}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            showFirmsLayer
              ? 'bg-red-500/20 text-red-300 ring-1 ring-red-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Toggle NASA FIRMS active thermal/wildfire hotspots"
        >
          <Flame className="h-3 w-3" />
          Fires
        </button>

        <button
          type="button"
          onClick={onToggleMaritimeLayer}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            showMaritimeLayer
              ? 'bg-cyan-500/20 text-cyan-300 ring-1 ring-cyan-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Toggle live Open Waters AIS oil & LNG tanker arrowheads across global shipping routes"
        >
          <Anchor className="h-3 w-3" />
          Maritime
        </button>

        <button
          type="button"
          onClick={onToggleOilGasLayer}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition ${
            showOilGasLayer
              ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/40'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Toggle Oil & Gas production layer: basins, LNG/oil hubs, ports & clickable countries (EIA)"
        >
          <Fuel className="h-3 w-3" />
          Oil &amp; Gas
        </button>
      </div>

      {/* Interaction & View Controls */}
      <div className="pointer-events-auto flex w-fit flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-[#181b1f]/88 p-1.5 shadow-lg backdrop-blur-md">
        <button
          type="button"
          onClick={() => onModeChange('orbit')}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
            interactionMode === 'orbit'
              ? 'bg-zinc-200 text-zinc-950'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Orbit globe (O)"
        >
          <Globe2 className="h-3.5 w-3.5" />
          Orbit
        </button>

        <button
          type="button"
          onClick={() => onModeChange('select')}
          className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
            interactionMode === 'select'
              ? 'bg-blue-500 text-white'
              : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
          }`}
          title="Click and drag on globe to select area (S)"
        >
          <BoxSelect className="h-3.5 w-3.5" />
          Select Area
        </button>

        <span className="mx-0.5 h-4 w-px bg-white/10" />

        <button
          type="button"
          onClick={onResetView}
          className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-zinc-400 transition hover:bg-white/5 hover:text-zinc-200"
          title="Reset camera view"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {hasSelection && (
          <button
            type="button"
            onClick={onClearSelection}
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs text-zinc-300 transition hover:bg-white/10 hover:text-white"
            title="Clear selected area (Esc)"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      <div className="flex items-center gap-2 px-1 text-[11px] text-zinc-500">
        <span className="font-mono-tech text-zinc-400">
          {borderLod === 'state'
            ? 'LOD: Country + State/Province'
            : 'LOD: Country Borders'}
        </span>
        <span>·</span>
        <span>
          {interactionMode === 'select'
            ? 'Click & drag on globe to inspect region'
            : 'Drag to orbit · Shift+Drag to select area'}
        </span>
      </div>
    </div>
  );
}
