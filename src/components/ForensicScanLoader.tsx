import { useEffect, useState } from 'react';

interface ForensicScanLoaderProps {
  sourceLabel: string;
  isLiveGemini: boolean;
  onCancel?: () => void;
}

const PIPELINE_STAGES = [
  'Extracting evidence & telemetry',
  'Fingerprinting system layer',
  'Verifying advisories & ground truth',
  'Reconstructing causal blast graph',
  'Synthesizing remediation fix kits',
];

export function ForensicScanLoader({ sourceLabel, isLiveGemini, onCancel }: ForensicScanLoaderProps) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    const intervalMs = isLiveGemini ? 1500 : 180;
    const timer = window.setInterval(() => {
      setStageIndex((prev) => (prev < PIPELINE_STAGES.length - 1 ? prev + 1 : prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isLiveGemini]);

  const progressPct = Math.round(((stageIndex + 1) / PIPELINE_STAGES.length) * 100);

  return (
    <section
      aria-label="Forensic analysis in progress"
      className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 space-y-6"
    >
      {/* Minimal Horizontal Progress Strip */}
      <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50 truncate">
              {PIPELINE_STAGES[stageIndex]}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
              {sourceLabel}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
              {progressPct}%
            </span>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 border border-zinc-200 dark:border-zinc-800 rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </div>

        <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-zinc-900 dark:bg-zinc-100 transition-transform duration-300 ease-out origin-left"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400 dark:text-zinc-500">
          {PIPELINE_STAGES.map((label, idx) => (
            <span
              key={label}
              className={
                idx <= stageIndex
                  ? 'text-zinc-800 dark:text-zinc-200 font-medium transition-colors'
                  : ''
              }
            >
              {idx + 1}. {label}
            </span>
          ))}
        </div>
      </div>

      {/* Clean Skeleton Shimmer Preview Matching 65/35 Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-8 items-start">
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="h-3.5 w-44 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2.5">
                <div className="h-3 w-28 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
                <div className="h-4 w-full rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
                <div className="h-4 w-4/5 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
              </div>
              <div className="space-y-2.5">
                <div className="h-3 w-28 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
                <div className="h-4 w-full rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
                <div className="h-4 w-3/4 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="h-3.5 w-36 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
            <div className="h-48 w-full rounded-lg bg-zinc-50 dark:bg-zinc-900/70 skeleton-shimmer" />
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <div className="h-3.5 w-40 rounded bg-zinc-100 dark:bg-zinc-800/80 skeleton-shimmer" />
            <div className="space-y-3 pt-1">
              <div className="h-14 w-full rounded-lg bg-zinc-50 dark:bg-zinc-900/70 skeleton-shimmer" />
              <div className="h-14 w-full rounded-lg bg-zinc-50 dark:bg-zinc-900/70 skeleton-shimmer" />
              <div className="h-14 w-full rounded-lg bg-zinc-50 dark:bg-zinc-900/70 skeleton-shimmer" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
