import { useCallback, useEffect, useRef, useState } from 'react';
import { Archive, Command, Moon, Plus, Sun } from 'lucide-react';
import type {
  AudienceDepth,
  ChatMessage,
  ForensicCase,
  IntakeAttachment,
  PivotResolution,
  ToastItem,
  VerificationStep,
} from './types/forensics';
import { LIVE_DEMOS, type DemoPreset } from './data/demos';
import { IntakePortal } from './components/IntakePortal';
import { AcousticDecoderModal, CameraHudModal } from './components/CaptureModals';
import { ForensicScanLoader } from './components/ForensicScanLoader';
import { ForensicCommandCenter } from './components/ForensicCommandCenter';
import { VoiceMechanicHud } from './components/VoiceMechanicHud';
import { CrimeSceneChatDrawer } from './components/CrimeSceneChatDrawer';
import { CaseVaultView } from './components/CaseVaultView';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { ToastContainer } from './components/ToastContainer';
import {
  normalizeArBoundingBoxes,
  normalizeForensicCase,
  prepareVaultCasesForStorage,
} from './utils/forensicsLogic';

type AppSection = 'intake' | 'vault' | 'command';
type ThemeMode = 'light' | 'dark';

const VAULT_STORAGE_KEY = 'aether9_case_vault_v1';
const THEME_STORAGE_KEY = 'aether9_theme';
const MAX_ATTACHMENTS = 5;

async function parseApiJson<T>(response: Response): Promise<T & { error?: string }> {
  const text = await response.text();
  if (!text) {
    return {} as T & { error?: string };
  }
  try {
    return JSON.parse(text) as T & { error?: string };
  } catch {
    return {
      error: `Server returned unexpected response (HTTP ${response.status}).`,
    } as T & { error?: string };
  }
}

function loadVaultCases(): ForensicCase[] {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((entry) => normalizeForensicCase(entry));
  } catch {
    return [];
  }
}

function saveVaultCases(cases: ForensicCase[]) {
  const compact = prepareVaultCasesForStorage(cases, 30);
  for (let limit = compact.length; limit >= 0; limit = Math.floor(limit / 2)) {
    try {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(compact.slice(0, limit)));
      return;
    } catch {
      if (limit === 0) return;
    }
  }
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Default to Light Mode
  }
  return 'light';
}

function buildCaseContextSummary(c: ForensicCase): string {
  return [
    `Case ID: ${c.caseId}`,
    `Title: ${c.title}`,
    `Domain: ${c.domain} (${c.stackBadge})`,
    `Severity: ${c.severity} | Confidence: ${c.confidence}%`,
    `Verdict (Engineer): ${c.verdict.engineer}`,
    `Origin -> Failure: ${c.telemetryRibbon.origin} -> ${c.telemetryRibbon.propagation} -> ${c.telemetryRibbon.failure}`,
    `Expected: ${c.expectedReality.summary} (${c.expectedReality.technicalProof})`,
    `Actual: ${c.actualReality.summary} (${c.actualReality.technicalProof})`,
    `Diagnostic Probe: ${c.diagnosticProbe.command}`,
  ].join('\n');
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [vaultCases, setVaultCases] = useState<ForensicCase[]>(() => loadVaultCases());
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [section, setSection] = useState<AppSection>('intake');
  const [depth, setDepth] = useState<AudienceDepth>('engineer');

  const [evidenceText, setEvidenceText] = useState('');
  const [attachments, setAttachments] = useState<IntakeAttachment[]>([]);
  const [intakeError, setIntakeError] = useState<string | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanLabel, setScanLabel] = useState('');
  const [scanIsLiveGemini, setScanIsLiveGemini] = useState(false);

  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [acousticModalOpen, setAcousticModalOpen] = useState(false);
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [pivotingStepId, setPivotingStepId] = useState<string | null>(null);
  const [chatByCase, setChatByCase] = useState<Record<string, ChatMessage[]>>({});
  const [chatLoading, setChatLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const scanAbortRef = useRef<AbortController | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const attachmentsRef = useRef<IntakeAttachment[]>(attachments);
  attachmentsRef.current = attachments;

  const activeCase = vaultCases.find((c) => c.caseId === activeCaseId) ?? null;

  const cancelPendingScan = useCallback(() => {
    if (scanAbortRef.current) {
      scanAbortRef.current.abort();
      scanAbortRef.current = null;
    }
    if (demoTimerRef.current !== null) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setIsScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      if (demoTimerRef.current !== null) window.clearTimeout(demoTimerRef.current);
      attachmentsRef.current.forEach((a) => {
        if (a.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(a.previewUrl);
      });
    };
  }, []);

  // Sync .dark class on <html> and persist preference
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  const pushToast = useCallback((tone: ToastItem['tone'], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-1), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    saveVaultCases(vaultCases);
  }, [vaultCases]);

  // Support ?autostart=1 for instant Command Center entry in automated checks
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const demo = LIVE_DEMOS[0].dossier;
      setVaultCases((prev) => {
        const exists = prev.some((c) => c.caseId === demo.caseId);
        return exists ? prev : [demo, ...prev];
      });
      setActiveCaseId(demo.caseId);
      setSection('command');
    }
  }, []);

  // Global Cmd+K / Ctrl+K shortcut for Quick Command Palette
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  function upsertCase(updated: ForensicCase) {
    setVaultCases((prev) => {
      const filtered = prev.filter((c) => c.caseId !== updated.caseId);
      return [updated, ...filtered];
    });
  }

  function updateActiveCase(updater: (prev: ForensicCase) => ForensicCase) {
    if (!activeCaseId) return;
    setVaultCases((prev) =>
      prev.map((item) => (item.caseId === activeCaseId ? updater(item) : item))
    );
  }

  async function handleCopyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast('success', `Copied ${label} to clipboard.`);
    } catch {
      pushToast('warn', `Clipboard blocked — select and copy ${label} manually.`);
    }
  }

  const addAttachmentSafely = useCallback(
    (att: IntakeAttachment, successMessage?: string) => {
      setAttachments((prev) => {
        if (prev.length >= MAX_ATTACHMENTS) {
          if (att.previewUrl?.startsWith('blob:')) URL.revokeObjectURL(att.previewUrl);
          pushToast('warn', `Maximum ${MAX_ATTACHMENTS} attachments per scan. Remove one to add another.`);
          return prev;
        }
        setIntakeError(null);
        if (successMessage) pushToast('success', successMessage);
        return [...prev, att];
      });
    },
    [pushToast]
  );

  const removeAttachmentSafely = useCallback((id: string) => {
    setAttachments((prev) => {
      const removed = prev.find((a) => a.id === id);
      if (removed?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((a) => a.id !== id);
    });
  }, []);

  async function handleScreenGrab() {
    if (attachments.length >= MAX_ATTACHMENTS) {
      pushToast('warn', `Maximum ${MAX_ATTACHMENTS} attachments per scan. Remove one first.`);
      return;
    }
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        pushToast('warn', 'Live screen capture is unavailable in this browser. Paste a screenshot with Ctrl+V instead.');
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15 } },
        audio: false,
      });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => window.setTimeout(r, 120));

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);

      stream.getTracks().forEach((t) => t.stop());

      const dataUrl = canvas.toDataURL('image/png');
      const base64Data = dataUrl.split(',')[1] ?? '';
      const sizeBytes = Math.round((base64Data.length * 3) / 4);

      addAttachmentSafely(
        {
          id: `screen-${Date.now()}`,
          name: `screen-grab-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.png`,
          mimeType: 'image/png',
          sizeBytes,
          kind: 'image',
          base64Data,
          previewUrl: dataUrl,
        },
        'Captured live screen frame.'
      );
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Screen capture was cancelled or denied. You can also press Ctrl+V to paste any screenshot.'
          : 'Unable to grab screen frame in this browser context.';
      pushToast('warn', msg);
    }
  }

  async function runLiveGeminiScan(textPayload: string, attList: IntakeAttachment[], label: string) {
    cancelPendingScan();
    const controller = new AbortController();
    scanAbortRef.current = controller;

    setIntakeError(null);
    setScanLabel(label);
    setScanIsLiveGemini(true);
    setIsScanning(true);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: textPayload,
          attachments: attList.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64Data: a.base64Data,
            textContent: a.textContent,
          })),
        }),
      });

      const payload = await parseApiJson<{
        analysis?: ForensicCase & {
          visualEvidenceBoxes?: ForensicCase['visualEvidence'] extends { boundingBoxes: infer B } ? B : never;
        };
      }>(response);

      if (controller.signal.aborted) return;

      if (!response.ok || !payload.analysis) {
        throw new Error(payload.error || `Server returned HTTP ${response.status}`);
      }

      const raw = payload.analysis;
      const normalized = normalizeForensicCase(raw);
      const firstImage = attList.find((a) => a.kind === 'image' && a.previewUrl);
      const originNodeId = normalized.blastGraph.nodes.find((n) => n.role === 'origin')?.id;
      const crashNodeId = normalized.blastGraph.nodes.find((n) => n.role === 'crash')?.id;

      const hydratedCase: ForensicCase = {
        ...normalized,
        visualEvidence: firstImage
          ? {
              imageUrl: firstImage.previewUrl!,
              caption: `Uploaded Visual Evidence — ${firstImage.name}`,
              boundingBoxes: normalizeArBoundingBoxes(raw.visualEvidenceBoxes, {
                fallbackTitle: normalized.title,
                fallbackDetail: normalized.actualReality.summary,
                fallbackOriginNodeId: originNodeId,
                fallbackCrashNodeId: crashNodeId,
              }),
            }
          : normalized.visualEvidence,
      };

      upsertCase(hydratedCase);
      setActiveCaseId(hydratedCase.caseId);
      setSection('command');
      setVoiceModeOpen(false);
      pushToast('success', `Forensic dossier ${hydratedCase.caseId} ready.`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      const message = err instanceof Error ? err.message : 'Forensic analysis request failed.';
      setIntakeError(message);
      pushToast('error', message);
    } finally {
      if (scanAbortRef.current === controller) {
        scanAbortRef.current = null;
        setIsScanning(false);
      }
    }
  }

  function handleSubmitCustomScan() {
    if (!evidenceText.trim() && attachments.length === 0) {
      setIntakeError('Paste an error trace, describe a symptom, or attach a capture before analyzing.');
      return;
    }
    const label =
      attachments.length > 0
        ? `${attachments.length} attachment${attachments.length > 1 ? 's' : ''} + evidence trace`
        : evidenceText.trim().slice(0, 64);
    void runLiveGeminiScan(evidenceText.trim(), attachments, label);
  }

  function handleLaunchDemo(demo: DemoPreset) {
    cancelPendingScan();
    setIntakeError(null);
    setScanLabel(`${demo.shortLabel} (${demo.domainLabel})`);
    setScanIsLiveGemini(false);
    setIsScanning(true);

    demoTimerRef.current = window.setTimeout(() => {
      demoTimerRef.current = null;
      const cloned: ForensicCase = {
        ...demo.dossier,
        createdAt: new Date().toISOString(),
      };
      upsertCase(cloned);
      setActiveCaseId(cloned.caseId);
      setIsScanning(false);
      setSection('command');
      setVoiceModeOpen(false);
      pushToast('info', `Loaded ${demo.shortLabel} dossier (${cloned.caseId}).`);
    }, 900);
  }

  async function handlePivotStep(step: VerificationStep): Promise<string | null> {
    if (!activeCase) return null;
    setPivotingStepId(step.id);

    try {
      const response = await fetch('/api/pivot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseContext: buildCaseContextSummary(activeCase),
          failedStep: `Step ${step.stepNumber} (${step.title}): ${step.action} | Expected signal not observed: ${step.successSignal}`,
        }),
      });

      const payload = await parseApiJson<{ pivot?: PivotResolution }>(response);

      if (!response.ok || !payload.pivot) {
        throw new Error(payload.error || 'Unable to recalibrate pivot branch.');
      }

      const newPivot = payload.pivot;
      updateActiveCase((prev) => ({
        ...prev,
        pivots: [newPivot, ...(prev.pivots ?? [])],
      }));
      pushToast('success', `Pivot generated: ${newPivot.newHypothesis}`);
      return `${newPivot.newHypothesis}. ${newPivot.nextActions[0] ?? ''}`;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Pivot request failed.';
      pushToast('error', message);
      return null;
    } finally {
      setPivotingStepId(null);
    }
  }

  async function handleSendCrimeSceneQuestion(question: string) {
    if (!activeCase) return;
    const caseId = activeCase.caseId;
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };
    const priorHistory = chatByCase[caseId] ?? [];

    setChatByCase((prev) => ({
      ...prev,
      [caseId]: [...(prev[caseId] ?? []), userMsg],
    }));
    setChatLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caseContext: buildCaseContextSummary(activeCase),
          history: priorHistory,
          question,
        }),
      });
      const payload = await parseApiJson<{
        answer?: string;
        sources?: ChatMessage['sources'];
      }>(response);
      if (!response.ok || !payload.answer) {
        throw new Error(payload.error || 'Crime-scene query failed.');
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now()}-ai`,
        role: 'assistant',
        content: payload.answer,
        timestamp: new Date().toISOString(),
        sources: payload.sources,
      };
      setChatByCase((prev) => ({
        ...prev,
        [caseId]: [...(prev[caseId] ?? []), assistantMsg],
      }));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Query failed.';
      pushToast('error', message);
      const errMsg: ChatMessage = {
        id: `msg-${Date.now()}-err`,
        role: 'assistant',
        content: `Unable to complete query: ${message}`,
        timestamp: new Date().toISOString(),
      };
      setChatByCase((prev) => ({
        ...prev,
        [caseId]: [...(prev[caseId] ?? []), errMsg],
      }));
    } finally {
      setChatLoading(false);
    }
  }

  async function handleRunLiveRescanOnActive() {
    if (!activeCase) return;
    const demoPreset = LIVE_DEMOS.find((d) => d.id === activeCase.demoId);
    const seedText = demoPreset?.rawInputPreview || activeCase.deepVault.rawEvidenceExtract;
    const rescanAttachments: IntakeAttachment[] = [];

    if (activeCase.visualEvidence?.imageUrl) {
      try {
        const imgRes = await fetch(activeCase.visualEvidence.imageUrl);
        if (imgRes.ok) {
          const blob = await imgRes.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
            reader.onerror = () => reject(new Error('Failed to encode visual evidence'));
            reader.readAsDataURL(blob);
          });
          const base64Data = dataUrl.split(',')[1] ?? '';
          if (base64Data) {
            rescanAttachments.push({
              id: `rescan-img-${Date.now()}`,
              name: `${activeCase.caseId.toLowerCase()}-evidence.png`,
              mimeType: blob.type || 'image/png',
              sizeBytes: blob.size,
              kind: 'image',
              base64Data,
              previewUrl: dataUrl,
            });
          }
        }
      } catch {
        // Proceed with text-only live rescan if image encoding fails
      }
    }

    void runLiveGeminiScan(seedText, rescanAttachments, `Live Grounded Re-Scan: ${activeCase.title}`);
  }

  const depthOptions: { key: AudienceDepth; label: string }[] = [
    { key: 'panic', label: 'Panic' },
    { key: 'engineer', label: 'Engineer' },
    { key: 'exec', label: 'Exec' },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAFA] dark:bg-[#09090B] text-[#09090B] dark:text-[#FAFAFA] flex flex-col transition-colors duration-200">
      {/* Consolidated Minimal Sticky Glass Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#FAFAFA]/85 dark:bg-[#09090B]/85 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80 transition-colors duration-200">
        <div className="max-w-[1380px] mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Clean Brand Mark */}
          <div className="flex items-center gap-2 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                cancelPendingScan();
                setSection(activeCase && section !== 'command' ? 'command' : 'intake');
              }}
              aria-label="AETHER-9 Home"
              className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-md bg-zinc-950 dark:bg-zinc-50 text-white dark:text-zinc-950 flex items-center justify-center text-[11px] font-mono font-semibold"
              >
                A9
              </span>
              <span className="hidden sm:inline">AETHER-9</span>
            </button>
          </div>

          {/* Center: Subtle Panic / Engineer / Exec Segmented Pill */}
          <div
            role="group"
            aria-label="Audience Depth Switcher"
            className="flex items-center p-0.5 bg-zinc-200/70 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 rounded-full shrink-0"
          >
            {depthOptions.map((opt) => {
              const active = depth === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setDepth(opt.key)}
                  aria-pressed={active}
                  className={`px-2.5 sm:px-3.5 py-1 text-xs font-medium rounded-full transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-[0_1px_2px_rgba(0,0,0,0.06)]'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Right: Command Palette + Theme Toggle + New Scan + Case Vault */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Open command palette"
              title="Quick command palette (⌘K)"
              data-testid="command-palette-btn"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:border-zinc-300 dark:hover:border-zinc-700 text-[11px] font-mono transition-colors duration-150 cursor-pointer shrink-0"
            >
              <Command className="w-3 h-3" />
              <span>K</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
              title={theme === 'light' ? 'Dark mode' : 'Light mode'}
              data-testid="theme-toggle-btn"
              className="w-8 h-8 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80 flex items-center justify-center transition-colors duration-150 cursor-pointer shrink-0"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            <button
              type="button"
              aria-label="New Scan"
              onClick={() => {
                cancelPendingScan();
                setSection('intake');
              }}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                section === 'intake'
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Scan</span>
            </button>

            <button
              type="button"
              aria-label={vaultCases.length > 0 ? `Case Vault (${vaultCases.length})` : 'Case Vault'}
              onClick={() => {
                cancelPendingScan();
                setSection('vault');
              }}
              className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap shrink-0 ${
                section === 'vault'
                  ? 'bg-zinc-950 text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/80'
              }`}
            >
              <Archive className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Case Vault</span>
              {vaultCases.length > 0 && (
                <span className="font-mono text-[11px] tabular-nums opacity-70">
                  {vaultCases.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Viewport */}
      <main className="flex-1 min-w-0">
        {isScanning ? (
          <ForensicScanLoader
            sourceLabel={scanLabel}
            isLiveGemini={scanIsLiveGemini}
            onCancel={() => {
              cancelPendingScan();
              pushToast('info', 'Scan cancelled.');
            }}
          />
        ) : section === 'command' && activeCase ? (
          <ForensicCommandCenter
            key={activeCase.caseId}
            forensicCase={activeCase}
            depth={depth}
            voiceModeOpen={voiceModeOpen}
            pivotingStepId={pivotingStepId}
            onToggleVoiceMode={() => setVoiceModeOpen((v) => !v)}
            onToggleCaseStatus={() =>
              updateActiveCase((prev) => ({
                ...prev,
                status: prev.status === 'Resolved' ? 'Open' : 'Resolved',
              }))
            }
            onRuleOutSuspect={(suspectId) =>
              updateActiveCase((prev) => ({
                ...prev,
                ruledOutSuspectIds: Array.from(
                  new Set([...(prev.ruledOutSuspectIds ?? []), suspectId])
                ),
              }))
            }
            onRestoreSuspect={(suspectId) =>
              updateActiveCase((prev) => ({
                ...prev,
                ruledOutSuspectIds: (prev.ruledOutSuspectIds ?? []).filter(
                  (id) => id !== suspectId
                ),
              }))
            }
            onResetSuspects={() =>
              updateActiveCase((prev) => ({ ...prev, ruledOutSuspectIds: [] }))
            }
            onToggleStep={(stepId) =>
              updateActiveCase((prev) => {
                const list = prev.completedStepIds ?? [];
                return {
                  ...prev,
                  completedStepIds: list.includes(stepId)
                    ? list.filter((id) => id !== stepId)
                    : [...list, stepId],
                };
              })
            }
            onResetSteps={() =>
              updateActiveCase((prev) => ({ ...prev, completedStepIds: [] }))
            }
            onPivotStep={(step) => {
              void handlePivotStep(step);
            }}
            onRunLiveRescan={handleRunLiveRescanOnActive}
            onCopyText={(text, label) => void handleCopyText(text, label)}
            onNotify={pushToast}
          />
        ) : section === 'vault' ? (
          <CaseVaultView
            cases={vaultCases}
            onOpenCase={(id) => {
              setActiveCaseId(id);
              setSection('command');
              setVoiceModeOpen(false);
            }}
            onToggleStatus={(id) =>
              setVaultCases((prev) =>
                prev.map((c) =>
                  c.caseId === id
                    ? { ...c, status: c.status === 'Resolved' ? 'Open' : 'Resolved' }
                    : c
                )
              )
            }
            onDeleteCase={(id) => {
              setVaultCases((prev) => prev.filter((c) => c.caseId !== id));
              if (activeCaseId === id) setActiveCaseId(null);
              pushToast('info', `Removed ${id} from Case Vault.`);
            }}
            onImportCases={(imported) => {
              setVaultCases((prev) => {
                const importedIds = new Set(imported.map((c) => c.caseId));
                return [...imported, ...prev.filter((c) => !importedIds.has(c.caseId))];
              });
              pushToast(
                'success',
                `Imported ${imported.length} forensic case${imported.length === 1 ? '' : 's'} into Case Vault.`
              );
            }}
            onNotify={pushToast}
            onStartNewScan={() => setSection('intake')}
          />
        ) : (
          <IntakePortal
            evidenceText={evidenceText}
            attachments={attachments}
            errorBanner={intakeError}
            onChangeText={(val) => {
              setEvidenceText(val);
              if (intakeError) setIntakeError(null);
            }}
            onAddAttachment={(att) => addAttachmentSafely(att, `Attached ${att.name}`)}
            onRemoveAttachment={removeAttachmentSafely}
            onRejectFile={(msg) => {
              setIntakeError(msg);
              pushToast('warn', msg);
            }}
            onOpenCamera={() => setCameraModalOpen(true)}
            onOpenAcoustic={() => setAcousticModalOpen(true)}
            onTriggerScreenGrab={() => void handleScreenGrab()}
            onSubmitAnalysis={handleSubmitCustomScan}
            onLaunchDemo={handleLaunchDemo}
          />
        )}
      </main>

      {/* Live Capture Modals */}
      <CameraHudModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCapture={(att) => {
          addAttachmentSafely(att, `Captured camera frame: ${att.name}`);
          setSection('intake');
        }}
      />

      <AcousticDecoderModal
        isOpen={acousticModalOpen}
        onClose={() => setAcousticModalOpen(false)}
        onCapture={(att) => {
          addAttachmentSafely(att, `Attached acoustic capture: ${att.name}`);
          setSection('intake');
        }}
      />

      {/* Hands-Free Voice Mechanic Co-Pilot & Floating Ask the Crime Scene Bar */}
      {section === 'command' && activeCase && !isScanning && (
        <>
          <VoiceMechanicHud
            key={`voice-${activeCase.caseId}`}
            isOpen={voiceModeOpen}
            forensicCase={activeCase}
            depth={depth}
            onClose={() => setVoiceModeOpen(false)}
            onCompleteStep={(stepId) =>
              updateActiveCase((prev) => ({
                ...prev,
                completedStepIds: Array.from(new Set([...(prev.completedStepIds ?? []), stepId])),
              }))
            }
            onTriggerPivot={handlePivotStep}
          />
          <CrimeSceneChatDrawer
            key={`chat-${activeCase.caseId}`}
            forensicCase={activeCase}
            messages={chatByCase[activeCase.caseId] ?? []}
            isLoading={chatLoading}
            onSendMessage={(q) => void handleSendCrimeSceneQuestion(q)}
          />
        </>
      )}

      <CommandPaletteModal
        isOpen={commandPaletteOpen}
        theme={theme}
        depth={depth}
        vaultCases={vaultCases}
        onClose={() => setCommandPaletteOpen(false)}
        onStartNewScan={() => {
          cancelPendingScan();
          setSection('intake');
        }}
        onOpenVault={() => {
          cancelPendingScan();
          setSection('vault');
        }}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onChangeDepth={setDepth}
        onLaunchDemo={handleLaunchDemo}
        onOpenCase={(id) => {
          cancelPendingScan();
          setActiveCaseId(id);
          setSection('command');
          setVoiceModeOpen(false);
        }}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

