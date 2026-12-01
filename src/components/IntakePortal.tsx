import { useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  Monitor,
  Camera,
  Mic,
  Film,
  Paperclip,
  ArrowRight,
  X,
  FileCode2,
  Image as ImageIcon,
  Volume2,
  AlertCircle,
  Cpu,
  Server,
  Smartphone,
  Wifi,
  Boxes,
  Globe,
  Gauge,
} from 'lucide-react';
import type { IntakeAttachment } from '../types/forensics';
import { LIVE_DEMOS, type DemoPreset } from '../data/demos';
import { detectEvidenceSignatures } from '../utils/forensicsLogic';

interface IntakePortalProps {
  evidenceText: string;
  attachments: IntakeAttachment[];
  errorBanner: string | null;
  onChangeText: (value: string) => void;
  onAddAttachment: (att: IntakeAttachment) => void;
  onRemoveAttachment: (id: string) => void;
  onRejectFile?: (reason: string) => void;
  onOpenCamera: () => void;
  onOpenAcoustic: () => void;
  onTriggerScreenGrab: () => void;
  onSubmitAnalysis: () => void;
  onLaunchDemo: (demo: DemoPreset) => void;
}

const MAX_FILE_BYTES = 12 * 1024 * 1024; // 12 MB
const MAX_FILES_PER_SCAN = 5;

const ACCEPTED_FILE_EXTENSIONS =
  '.log,.txt,.json,.har,.yml,.yaml,.xml,.dmp,.ips,.pdf,.java,.ts,.tsx,.js,.py,.rs,.cpp,.c,.sql,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov,.mp3,.wav';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDemoIcon(domainLabel: string) {
  const lower = domainLabel.toLowerCase();
  if (lower.includes('hardware') || lower.includes('bios')) return Cpu;
  if (lower.includes('backend') || lower.includes('jvm')) return Server;
  if (lower.includes('mobile')) return Smartphone;
  if (lower.includes('network')) return Wifi;
  if (lower.includes('cloud') || lower.includes('devops')) return Boxes;
  if (lower.includes('frontend') || lower.includes('web')) return Globe;
  if (lower.includes('automotive') || lower.includes('obd')) return Gauge;
  return Monitor;
}

export function IntakePortal({
  evidenceText,
  attachments,
  errorBanner,
  onChangeText,
  onAddAttachment,
  onRemoveAttachment,
  onRejectFile,
  onOpenCamera,
  onOpenAcoustic,
  onTriggerScreenGrab,
  onSubmitAnalysis,
  onLaunchDemo,
}: IntakePortalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const detectedSignatures = useMemo(
    () => detectEvidenceSignatures(evidenceText),
    [evidenceText]
  );

  async function processFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    const availableSlots = Math.max(0, MAX_FILES_PER_SCAN - attachments.length);
    if (availableSlots === 0) {
      onRejectFile?.(`Maximum ${MAX_FILES_PER_SCAN} attachments per scan. Remove an attachment first.`);
      return;
    }
    if (incoming.length > availableSlots) {
      onRejectFile?.(`Only ${availableSlots} more attachment${availableSlots === 1 ? '' : 's'} can be added (max ${MAX_FILES_PER_SCAN}).`);
    }

    const files = incoming.slice(0, availableSlots);
    for (const file of files) {
      if (file.size === 0) {
        onRejectFile?.(`Skipped "${file.name}" because the file is empty.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        onRejectFile?.(`"${file.name}" (${formatBytes(file.size)}) exceeds the 12 MB per-file limit.`);
        continue;
      }

      const mimeType = file.type || inferMimeType(file.name);
      const kind: IntakeAttachment['kind'] = mimeType.startsWith('image/')
        ? 'image'
        : mimeType.startsWith('audio/')
          ? 'audio'
          : mimeType.startsWith('video/')
            ? 'video'
            : 'file';

      try {
        const dataUrl = await readAsDataUrl(file);
        const base64Data = dataUrl.split(',')[1] ?? '';
        let textContent: string | undefined;

        if (kind === 'file' && !mimeType.includes('pdf')) {
          try {
            textContent = (await file.text()).slice(0, 20_000);
          } catch {
            textContent = undefined;
          }
        }

        onAddAttachment({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType,
          sizeBytes: file.size,
          kind,
          base64Data,
          previewUrl: kind === 'image' || kind === 'video' || kind === 'audio' ? dataUrl : undefined,
          textContent,
        });
      } catch {
        onRejectFile?.(`Could not read "${file.name}". Try exporting or copying its contents directly.`);
      }
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pastedImages: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          pastedImages.push(
            new File([blob], `clipboard-screenshot-${Date.now()}.png`, { type: item.type })
          );
        }
      }
    }
    if (pastedImages.length > 0) {
      e.preventDefault();
      void processFiles(pastedImages);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) {
      void processFiles(e.dataTransfer.files);
    }
  }

  const captureActions = [
    {
      label: 'Screen Grab',
      tooltip: 'Capture live window or monitor frame',
      icon: Monitor,
      onClick: onTriggerScreenGrab,
    },
    {
      label: 'Camera',
      tooltip: 'Open camera viewfinder for hardware or BSOD',
      icon: Camera,
      onClick: onOpenCamera,
    },
    {
      label: 'Audio',
      tooltip: 'Record BIOS beeps, coil whine, or spoken symptoms (FFT)',
      icon: Mic,
      onClick: onOpenAcoustic,
    },
    {
      label: 'Video',
      tooltip: 'Upload blinking LEDs or boot-loop video clip',
      icon: Film,
      onClick: () => videoInputRef.current?.click(),
    },
    {
      label: 'Attach File',
      tooltip: 'Upload logs, screenshots, dumps, YAML, HAR, or source files',
      icon: Paperclip,
      onClick: () => fileInputRef.current?.click(),
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-14 sm:pt-24 pb-20">
      {/* Serene Centered Hero Composition */}
      <div className="text-center max-w-2xl mx-auto mb-9">
        <h1 className="text-3xl sm:text-[40px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 leading-[1.15] [text-wrap:balance]">
          Dissect any failure across any stack
        </h1>
        <p className="text-sm sm:text-[15px] text-zinc-600 dark:text-zinc-400 mt-3 leading-relaxed">
          Paste logs, stop codes, or screenshots—or capture live screen, camera, and audio evidence.
        </p>
      </div>

      {/* Unified Elevated Command Card */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) {
            setIsDragging(false);
          }
        }}
        onDrop={handleDrop}
        className={`bg-white dark:bg-[#111113] border rounded-2xl transition-all duration-150 ${
          isDragging
            ? 'border-zinc-900 dark:border-zinc-300 ring-2 ring-zinc-900/10 dark:ring-zinc-100/10'
            : 'border-zinc-200 dark:border-zinc-800 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none focus-within:border-zinc-400 dark:focus-within:border-zinc-600'
        }`}
      >
        <div className="p-5 pb-3">
          <label htmlFor="aether-omnibox" className="sr-only">
            Forensic evidence input
          </label>
          <textarea
            id="aether-omnibox"
            value={evidenceText}
            onChange={(e) => onChangeText(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                onSubmitAnalysis();
              }
            }}
            rows={5}
            placeholder="Paste stack traces, Event XML, dmesg, Android logcat, Kubernetes YAML, SQL errors, BIOS hex codes, OBD-II codes, or press Ctrl+V to paste a screenshot..."
            className="w-full bg-transparent text-[14px] font-mono text-zinc-950 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none resize-y leading-relaxed"
          />

          {/* Live Deterministic Evidence Signature Pre-Flight Strip */}
          {detectedSignatures.length > 0 && (
            <div
              data-testid="detected-signatures-strip"
              className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-wrap items-center gap-2 text-[11px]"
            >
              <span className="text-zinc-400 dark:text-zinc-500 font-medium">Detected:</span>
              {detectedSignatures.map((sig) => (
                <span
                  key={`${sig.label}-${sig.matchedToken}`}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
                >
                  <span className="font-medium">{sig.label}</span>
                  <span className="font-mono text-amber-700 dark:text-amber-400">
                    {sig.matchedToken}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Attached Evidence Strip */}
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="inline-flex items-center gap-2 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs"
                >
                  {att.kind === 'image' && att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded object-cover border border-zinc-200 dark:border-zinc-700"
                    />
                  ) : att.kind === 'audio' ? (
                    <Volume2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  ) : att.kind === 'video' ? (
                    <Film className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  ) : att.kind === 'image' ? (
                    <ImageIcon className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  ) : (
                    <FileCode2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0" />
                  )}
                  <div className="min-w-0 max-w-[180px]">
                    <p className="text-zinc-900 dark:text-zinc-100 truncate font-medium leading-tight">
                      {att.name}
                    </p>
                    <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {formatBytes(att.sizeBytes)}
                      {att.kind === 'image' && (
                        <span className="text-emerald-600 dark:text-emerald-400 ml-1.5">
                          · AR Ready
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveAttachment(att.id)}
                    aria-label={`Remove ${att.name}`}
                    className="text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 p-0.5 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {errorBanner && (
            <div
              role="alert"
              className="mt-3 px-3.5 py-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
          )}
        </div>

        {/* Minimal Bottom Capture & Submit Toolbar */}
        <div className="px-4 py-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1">
            {captureActions.map((action) => {
              const Icon = action.icon;
              return (
                <div key={action.label} className="relative group">
                  <button
                    type="button"
                    onClick={action.onClick}
                    aria-label={action.label}
                    title={action.tooltip}
                    className="w-9 h-9 rounded-lg text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center justify-center transition-colors duration-150 cursor-pointer"
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                  <span
                    role="tooltip"
                    className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-1/2 -translate-x-1/2 -top-8 px-2 py-1 rounded-md bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-[11px] font-medium whitespace-nowrap shadow-sm z-20"
                  >
                    {action.label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {evidenceText.trim().length > 0 && (
              <button
                type="button"
                onClick={() => onChangeText('')}
                className="text-xs text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
            <span className="hidden sm:inline text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
              ⌘↵
            </span>
            <button
              type="button"
              onClick={onSubmitAnalysis}
              className="px-4 py-2 text-xs sm:text-sm font-medium text-white bg-zinc-950 hover:bg-zinc-800 dark:text-zinc-950 dark:bg-zinc-50 dark:hover:bg-zinc-200 rounded-lg inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0"
            >
              Analyze
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <input
          ref={fileInputRef}
          data-testid="intake-file-input"
          type="file"
          multiple
          accept={ACCEPTED_FILE_EXTENSIONS}
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          onChange={(e) => {
            if (e.target.files?.length) {
              void processFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />
      </div>

      {/* 8 Cross-Domain Demos as Clean Monochrome Horizontal Pill Chips */}
      <div className="mt-8 text-center">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-3.5">
          Try a live diagnostic scenario
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {LIVE_DEMOS.map((demo) => {
            const Icon = getDemoIcon(demo.domainLabel);
            return (
              <button
                key={demo.id}
                type="button"
                onClick={() => onLaunchDemo(demo)}
                title={`${demo.domainLabel}: ${demo.tagLine}`}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400 dark:hover:border-zinc-600 hover:text-zinc-950 dark:hover:text-zinc-50 shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:shadow-none transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                <Icon className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
                <span>{demo.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function inferMimeType(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    pdf: 'application/pdf',
    json: 'application/json',
    xml: 'application/xml',
    har: 'application/json',
  };
  return map[ext] || 'text/plain';
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}
