import { AlertTriangle, X } from 'lucide-react';
import type { MaritimeStatusResponse } from '../types/news';

interface MaritimeLoadingOverlayProps {
  status: MaritimeStatusResponse | null;
  visible: boolean;
  onDismissError: () => void;
}

export function MaritimeLoadingOverlay({
  status,
  visible,
  onDismissError,
}: MaritimeLoadingOverlayProps) {
  if (!visible || !status) return null;

  const pct =
    status.totalBoxes > 0
      ? Math.min(
          100,
          Math.round((status.completedBoxes / status.totalBoxes) * 100),
        )
      : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#111315]/78 backdrop-blur-[2px] grayscale-[40%]"
    >
      {/* Centered small catgif + status */}
      <div className="flex max-w-sm flex-col items-center gap-3 rounded-xl border border-white/10 bg-[#181b1f]/90 px-6 py-5 text-center shadow-2xl backdrop-blur-md">
        <img
          src="/catgif.gif"
          alt="Loading ships"
          className="h-24 w-24 rounded-lg object-contain"
        />

        <div className="space-y-1">
          <p className="font-mono-tech text-xs font-medium tracking-wider text-zinc-100 uppercase">
            {status.errorMessage
              ? 'AIS Feed Limit Notice'
              : 'Loading Global AIS Tankers'}
          </p>
          <p className="font-mono-tech text-[11px] text-zinc-400">
            {status.completedBoxes} / {status.totalBoxes} corridors ·{' '}
            <span className="text-cyan-300">{status.shipsLoaded}</span> vessels
          </p>
          {status.loading && status.currentCorridor && (
            <p className="line-clamp-1 text-[10px] text-zinc-500">
              {status.currentCorridor}
            </p>
          )}
        </div>

        {status.errorMessage && (
          <div className="mt-1 flex w-full flex-col gap-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2.5 text-left text-[11px] text-amber-200">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>{status.errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={onDismissError}
              className="inline-flex items-center justify-center gap-1 self-end rounded border border-white/15 bg-white/10 px-2.5 py-1 text-[10px] font-medium text-zinc-100 hover:bg-white/15"
            >
              <X className="h-3 w-3" />
              Continue
            </button>
          </div>
        )}
      </div>

      {/* Minimalist loading bar at the bottom */}
      <div className="fixed inset-x-0 bottom-6 mx-auto flex w-[min(460px,86vw)] flex-col gap-1.5 px-2">
        <div className="flex items-center justify-between font-mono-tech text-[10px] text-zinc-400">
          <span>OPEN WATERS AIS · 2H CACHE</span>
          <span>{pct}%</span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-cyan-400 transition-all duration-300 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}
