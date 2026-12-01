import { useEffect, useState } from 'react';
import { Eye, EyeOff, ImageOff, Maximize2, X } from 'lucide-react';
import type { ArBoundingBox } from '../types/forensics';

interface ArEvidenceAnnotatorProps {
  imageUrl: string;
  caption: string;
  boundingBoxes: ArBoundingBox[];
  selectedNodeId: string | null;
  onSelectLinkedNode: (nodeId: string) => void;
}

export function ArEvidenceAnnotator({
  imageUrl,
  caption,
  boundingBoxes,
  selectedNodeId,
  onSelectLinkedNode,
}: ArEvidenceAnnotatorProps) {
  const [showOverlay, setShowOverlay] = useState(true);
  const [hoveredBoxId, setHoveredBoxId] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setHoveredBoxId(null);
    setLightboxOpen(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const activeBox =
    boundingBoxes.find((b) => b.id === hoveredBoxId) ??
    boundingBoxes.find((b) => b.linkedNodeId && b.linkedNodeId === selectedNodeId) ??
    boundingBoxes[0] ??
    null;

  function renderReticleStage(isLightbox = false) {
    return (
      <div
        className="relative w-full"
        data-testid={isLightbox ? 'ar-evidence-lightbox-stage' : 'ar-evidence-stage'}
      >
        <img
          src={imageUrl}
          alt={caption}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`w-full h-auto block rounded-lg ${isLightbox ? 'max-h-[76vh] object-contain mx-auto' : ''}`}
        />
        {showOverlay &&
          boundingBoxes.map((box) => {
            const [ymin, xmin, ymax, xmax] = box.box2d;
            const topPct = Math.max(0, Math.min(96, ymin / 10));
            const leftPct = Math.max(0, Math.min(96, xmin / 10));
            const heightPct = Math.max(5, Math.min(100 - topPct, (ymax - ymin) / 10));
            const widthPct = Math.max(6, Math.min(100 - leftPct, (xmax - xmin) / 10));

            const isFocused = activeBox?.id === box.id;
            const placeLabelInsideTop = topPct < 9;
            const placeLabelBelow = !placeLabelInsideTop && ymin > 600 && topPct + heightPct < 91;
            const alignLabelRight = leftPct > 58;

            const borderColor =
              box.severity === 'critical'
                ? 'border-rose-500 bg-rose-500/[0.06]'
                : box.severity === 'origin'
                  ? 'border-amber-500 bg-amber-500/[0.06]'
                  : 'border-indigo-400 bg-indigo-500/[0.06]';

            const pillClass =
              box.severity === 'critical'
                ? 'bg-rose-600 text-white'
                : box.severity === 'origin'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-900/90 text-white';

            const subtleContrastRing = isFocused
              ? '0 0 0 1px rgba(255, 255, 255, 0.7), 0 2px 8px rgba(0, 0, 0, 0.25)'
              : '0 1px 4px rgba(0, 0, 0, 0.18)';

            const labelPosClass = placeLabelInsideTop
              ? 'top-1.5'
              : placeLabelBelow
                ? '-bottom-6'
                : '-top-6';

            return (
              <button
                key={`${isLightbox ? 'lb-' : ''}${box.id}`}
                type="button"
                data-testid={isLightbox ? 'ar-lightbox-reticle-box' : 'ar-reticle-box'}
                data-severity={box.severity}
                data-focused={isFocused ? 'true' : 'false'}
                onMouseEnter={() => setHoveredBoxId(box.id)}
                onFocus={() => setHoveredBoxId(box.id)}
                onClick={() => {
                  setHoveredBoxId(box.id);
                  if (box.linkedNodeId) onSelectLinkedNode(box.linkedNodeId);
                }}
                aria-label={`Inspect ${box.label}`}
                style={{
                  top: `${topPct}%`,
                  left: `${leftPct}%`,
                  width: `${widthPct}%`,
                  height: `${heightPct}%`,
                  boxShadow: subtleContrastRing,
                }}
                className={`absolute border-[1.5px] rounded-md transition-all duration-150 cursor-pointer text-left ${borderColor} ${
                  isFocused ? 'z-20 opacity-100' : 'z-10 opacity-85 hover:opacity-100'
                }`}
              >
                <span
                  className={`absolute ${labelPosClass} ${alignLabelRight ? 'right-0' : 'left-0'} px-2 py-0.5 rounded-full text-[10px] font-mono font-medium whitespace-nowrap shadow-xs max-w-[240px] truncate ${pillClass}`}
                >
                  {box.label}
                </span>
              </button>
            );
          })}
      </div>
    );
  }

  return (
    <section
      aria-label="Visual Evidence Annotator"
      className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
    >
      <div className="px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
            Visual Evidence
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400 hidden sm:inline truncate">
            · {caption}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!imgFailed && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Inspect evidence fullscreen"
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Expand</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowOverlay((v) => !v)}
            aria-pressed={showOverlay}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap ${
              showOverlay
                ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100'
            }`}
          >
            {showOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {showOverlay ? 'Annotations On' : 'Annotations Off'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] divide-y lg:divide-y-0 lg:divide-x divide-zinc-200/80 dark:divide-zinc-800">
        {/* Minimalist Photographic Frame with Razor-Thin 1.5px Callout Boxes */}
        <div className="relative bg-zinc-100 dark:bg-[#09090B] overflow-hidden flex items-center justify-center px-3 py-6">
          {imgFailed ? (
            <div className="p-10 text-center text-zinc-500 dark:text-zinc-400 flex flex-col items-center gap-2">
              <ImageOff className="w-6 h-6 text-zinc-400 dark:text-zinc-600" />
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">{caption}</p>
              <p className="text-[11px]">Visual evidence preview unavailable</p>
            </div>
          ) : (
            renderReticleStage(false)
          )}
        </div>

        {/* Hairline-Divided Optical Regions List (No Nested Cards) */}
        <div className="flex flex-col justify-between bg-white dark:bg-[#111113]">
          <div>
            <div className="px-5 py-3 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Detected fault regions
              </span>
              <span className="text-xs font-mono tabular-nums text-zinc-400 dark:text-zinc-500">
                {boundingBoxes.length}
              </span>
            </div>
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {boundingBoxes.map((box) => {
                const isSelected = activeBox?.id === box.id;
                const dotTone =
                  box.severity === 'critical'
                    ? 'bg-rose-500'
                    : box.severity === 'origin'
                      ? 'bg-amber-500'
                      : 'bg-indigo-500';

                return (
                  <button
                    key={box.id}
                    type="button"
                    onMouseEnter={() => setHoveredBoxId(box.id)}
                    onClick={() => {
                      setHoveredBoxId(box.id);
                      if (box.linkedNodeId) onSelectLinkedNode(box.linkedNodeId);
                    }}
                    className={`w-full text-left px-5 py-3.5 transition-colors duration-150 cursor-pointer ${
                      isSelected
                        ? 'bg-zinc-50 dark:bg-zinc-900/70'
                        : 'hover:bg-zinc-50/60 dark:hover:bg-zinc-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotTone}`} />
                        <span className="truncate font-mono">{box.label}</span>
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500 tabular-nums shrink-0">
                        [{box.box2d.join(', ')}]
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1.5 leading-relaxed">
                      {box.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="px-5 py-3 text-[11px] text-zinc-500 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/80">
            Select any region to highlight its corresponding node in the Blast Graph.
          </p>
        </div>
      </div>

      {lightboxOpen && !imgFailed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fullscreen Visual Evidence Inspector"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
        >
          <div className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-2xl max-w-5xl w-full overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  Visual Evidence Inspector
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {activeBox ? `${activeBox.label} — ${activeBox.detail}` : caption}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowOverlay((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {showOverlay ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {showOverlay ? 'Hide AR' : 'Show AR'}
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Close visual evidence inspector"
                  className="p-1.5 text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 rounded-lg cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-6 bg-zinc-950 flex items-center justify-center">
              <div className="w-full max-w-4xl">{renderReticleStage(true)}</div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

