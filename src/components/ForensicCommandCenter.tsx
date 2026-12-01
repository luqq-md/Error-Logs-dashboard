import { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  Copy,
  FileDown,
  FileJson,
  Printer,
  Share2,
  Mic,
  CheckCircle2,
  ArrowRight,
  GitPullRequest,
  Sparkles,
  ChevronDown,
  MoreHorizontal,
} from 'lucide-react';
import type { AudienceDepth, ForensicCase, VerificationStep } from '../types/forensics';
import {
  generateDossierMarkdown,
  generatePlainEnglishSummary,
  generateTicketText,
} from '../utils/forensicsLogic';
import { ArEvidenceAnnotator } from './ArEvidenceAnnotator';
import { BlastGraphSimulator } from './BlastGraphSimulator';
import { FixStudio } from './FixStudio';
import { RightIntelColumn } from './RightIntelColumn';

interface ForensicCommandCenterProps {
  forensicCase: ForensicCase;
  depth: AudienceDepth;
  voiceModeOpen: boolean;
  pivotingStepId: string | null;
  onToggleVoiceMode: () => void;
  onToggleCaseStatus: () => void;
  onRuleOutSuspect: (suspectId: string) => void;
  onRestoreSuspect: (suspectId: string) => void;
  onResetSuspects: () => void;
  onToggleStep: (stepId: string) => void;
  onResetSteps: () => void;
  onPivotStep: (step: VerificationStep) => void;
  onRunLiveRescan: () => void;
  onCopyText: (text: string, label: string) => void;
  onNotify: (tone: 'info' | 'success' | 'warn' | 'error', message: string) => void;
}

export function ForensicCommandCenter({
  forensicCase,
  depth,
  voiceModeOpen,
  pivotingStepId,
  onToggleVoiceMode,
  onToggleCaseStatus,
  onRuleOutSuspect,
  onRestoreSuspect,
  onResetSuspects,
  onToggleStep,
  onResetSteps,
  onPivotStep,
  onRunLiveRescan,
  onCopyText,
  onNotify,
}: ForensicCommandCenterProps) {
  const defaultNodeId =
    forensicCase.blastGraph.nodes.find((n) => n.role === 'origin')?.id ??
    forensicCase.blastGraph.nodes[0]?.id ??
    null;

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(defaultNodeId);
  const [actionsOpen, setActionsOpen] = useState(false);
  const actionsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!actionsOpen) return;
    function handleOutside(e: MouseEvent) {
      if (actionsRef.current && !actionsRef.current.contains(e.target as Node)) {
        setActionsOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setActionsOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [actionsOpen]);

  const ribbonString = `ORIGIN: ${forensicCase.telemetryRibbon.origin} -> PROPAGATION: ${forensicCase.telemetryRibbon.propagation} -> FAILURE: ${forensicCase.telemetryRibbon.failure}`;

  const severityTone =
    forensicCase.severity === 'P0 CRITICAL'
      ? 'text-rose-600 dark:text-rose-400'
      : forensicCase.severity === 'P1 HIGH'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-zinc-600 dark:text-zinc-400';

  const dnaMetrics = [
    { label: 'Data Loss', value: forensicCase.errorDna.dataLossRisk },
    { label: 'Hardware', value: forensicCase.errorDna.hardwareRisk },
    { label: 'Blast Radius', value: forensicCase.errorDna.blastRadius },
    { label: 'Complexity', value: forensicCase.errorDna.fixComplexity },
  ];

  function handleExportDossier() {
    const md = generateDossierMarkdown(forensicCase, depth);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${forensicCase.caseId.toLowerCase()}-dossier.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify('success', `Exported ${forensicCase.caseId.toLowerCase()}-dossier.md`);
  }

  function handleExportJson() {
    const payload = JSON.stringify(forensicCase, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${forensicCase.caseId.toLowerCase()}-dossier.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onNotify('success', `Exported ${forensicCase.caseId.toLowerCase()}-dossier.json`);
  }

  return (
    <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-8 pb-28 space-y-8">
      {/* EXECUTIVE VERDICT HEADER */}
      <section
        aria-label="Forensic Verdict Summary"
        className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none space-y-5"
      >
        {/* Top Row: Quiet Metadata + Clean Voice & Export/Actions Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
              {forensicCase.caseId}
            </span>
            <span aria-hidden="true">·</span>
            <span>{forensicCase.domain}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{forensicCase.stackBadge}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-mono font-medium ${severityTone}`}>{forensicCase.severity}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
              {forensicCase.confidence}% confidence
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">ETA {forensicCase.estimatedFixTime}</span>
            {forensicCase.status === 'Resolved' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Resolved
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleVoiceMode}
              aria-pressed={voiceModeOpen}
              className={`px-3 py-1.5 text-xs font-medium rounded-full border inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap ${
                voiceModeOpen
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              {voiceModeOpen ? 'Voice Active' : 'Voice Mode'}
            </button>

            <div className="relative" ref={actionsRef}>
              <button
                type="button"
                onClick={() => setActionsOpen((o) => !o)}
                aria-expanded={actionsOpen}
                aria-haspopup="menu"
                data-testid="export-actions-btn"
                className="px-3 py-1.5 text-xs font-medium rounded-lg border bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700 hover:text-zinc-950 dark:hover:text-zinc-50 inline-flex items-center gap-1.5 transition-colors duration-150 cursor-pointer whitespace-nowrap"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
                <span>Actions</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${
                    actionsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {actionsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-lg py-1.5 z-30 text-xs"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleExportDossier();
                      setActionsOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileDown className="w-3.5 h-3.5 text-zinc-400" />
                    Export Full Dossier (.md)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleExportJson();
                      setActionsOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <FileJson className="w-3.5 h-3.5 text-zinc-400" />
                    Export Case Backup (.json)
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setActionsOpen(false);
                      window.setTimeout(() => window.print(), 80);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5 text-zinc-400" />
                    Print / Save PDF Report
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCopyText(generateTicketText(forensicCase, depth), 'GitHub / Jira Ticket');
                      setActionsOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <GitPullRequest className="w-3.5 h-3.5 text-zinc-400" />
                    Copy GitHub / Jira Ticket
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onCopyText(generatePlainEnglishSummary(forensicCase), 'Plain-English summary');
                      setActionsOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 text-zinc-400" />
                    Copy Plain-English Summary
                  </button>
                  {forensicCase.isDemo && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActionsOpen(false);
                        onRunLiveRescan();
                      }}
                      className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                      Run Live Gemini Re-Scan
                    </button>
                  )}
                  <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onToggleCaseStatus();
                      setActionsOpen(false);
                    }}
                    className="w-full px-3.5 py-2 text-left text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800/80 flex items-center gap-2.5 cursor-pointer transition-colors"
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        forensicCase.status === 'Resolved'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-400'
                      }`}
                    />
                    {forensicCase.status === 'Resolved' ? 'Reopen Incident' : 'Mark Resolved'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Crisp Headline Verdict + Adaptive Explanation */}
        <div className="space-y-2 max-w-4xl">
          <h1 className="text-xl sm:text-[26px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug [text-wrap:balance]">
            {forensicCase.title}
          </h1>
          <p className="text-sm sm:text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {forensicCase.verdict[depth]}
          </p>
        </div>

        {/* Origin -> Crash Breadcrumb + Inline Error DNA Profile (Hairline Separated, No Nested Boxes) */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4 min-w-0">
          <div className="flex items-start sm:items-center justify-between gap-3 px-3.5 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 min-w-0 max-w-full">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs font-mono min-w-0 break-words">
              <span className="text-amber-600 dark:text-amber-400 font-medium break-words">
                {forensicCase.telemetryRibbon.origin}
              </span>
              <ArrowRight className="w-3 h-3 text-zinc-400 shrink-0" />
              <span className="text-zinc-600 dark:text-zinc-400 break-words">
                {forensicCase.telemetryRibbon.propagation}
              </span>
              <ArrowRight className="w-3 h-3 text-zinc-400 shrink-0" />
              <span className="text-rose-600 dark:text-rose-400 font-medium break-words">
                {forensicCase.telemetryRibbon.failure}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onCopyText(ribbonString, 'Origin to Failure path')}
              title="Copy causal path"
              className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Copy className="w-3 h-3" />
              Copy
            </button>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-5 gap-y-2.5 shrink-0">
            {dnaMetrics.map((m) => {
              const barTone =
                m.value >= 70
                  ? 'bg-rose-500'
                  : m.value >= 40
                    ? 'bg-amber-500'
                    : 'bg-emerald-500';
              return (
                <div key={m.label} className="sm:w-24 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500 dark:text-zinc-400">{m.label}</span>
                    <span className="font-mono tabular-nums text-zinc-900 dark:text-zinc-100 font-medium">
                      {m.value}%
                    </span>
                  </div>
                  <div className="h-1 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barTone}`}
                      style={{ width: `${Math.min(100, Math.max(0, m.value))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Conditional Safety Interlock Callout (Restrained Rose Hairline) */}
        {forensicCase.safetyInterlock.triggered && (
          <div
            role="alert"
            className="px-4 py-3.5 rounded-lg bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/90 dark:border-rose-900/60 flex items-start gap-3 overflow-hidden"
          >
            <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1 text-xs space-y-1 leading-relaxed text-zinc-800 dark:text-zinc-200 break-words">
              <p className="font-semibold text-rose-700 dark:text-rose-300">
                Safety Interlock — {forensicCase.safetyInterlock.hazardCategory}
              </p>
              <p>{forensicCase.safetyInterlock.warningMessage}</p>
              <p className="text-zinc-600 dark:text-zinc-400 break-words">
                <span className="font-medium text-zinc-800 dark:text-zinc-200">Backup first: </span>
                {forensicCase.safetyInterlock.requiredBackupFirst}
              </p>
            </div>
          </div>
        )}
      </section>

      {/* MAIN 2-COLUMN WORKSPACE (65% Left / 35% Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] gap-8 items-start">
        {/* LEFT COLUMN */}
        <div className="space-y-8 min-w-0">
          {/* AR Image Annotator (when visual evidence exists) */}
          {forensicCase.visualEvidence && (
            <ArEvidenceAnnotator
              imageUrl={forensicCase.visualEvidence.imageUrl}
              caption={forensicCase.visualEvidence.caption}
              boundingBoxes={forensicCase.visualEvidence.boundingBoxes}
              selectedNodeId={selectedNodeId}
              onSelectLinkedNode={setSelectedNodeId}
            />
          )}

          {/* Expected vs. Actual Comparison Table (Clean Hairline Split with Thin Top Accent) */}
          <section
            aria-label="Expected versus Actual Reality Comparison"
            className="bg-white dark:bg-[#111113] border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.04)] dark:shadow-none"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-200 dark:divide-zinc-800">
              {/* Expected Column */}
              <div className="relative flex flex-col justify-between min-w-0">
                <div aria-hidden="true" className="h-[2px] w-full bg-emerald-500/75" />
                <div className="p-6 flex-1 flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        Expected state
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                        Nominal
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {forensicCase.expectedReality.title || 'Expected System State'}
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {forensicCase.expectedReality.summary}
                    </p>
                    <p className="pt-1 font-mono text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed break-words">
                      {forensicCase.expectedReality.technicalProof}
                    </p>
                  </div>

                  {forensicCase.expectedReality.metrics.length > 0 && (
                    <div className="grid grid-cols-3 gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                      {forensicCase.expectedReality.metrics.map((m) => (
                        <div key={m.label} className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {m.label}
                          </p>
                          <p className="text-xs font-mono font-medium text-emerald-700 dark:text-emerald-400 tabular-nums truncate mt-0.5">
                            {m.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Actual Failing Column */}
              <div className="relative flex flex-col justify-between min-w-0">
                <div aria-hidden="true" className="h-[2px] w-full bg-rose-500/75" />
                <div className="p-6 flex-1 flex flex-col justify-between gap-4 min-w-0">
                  <div className="space-y-2.5 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-rose-700 dark:text-rose-400">
                        Actual failing state
                      </span>
                      <span className="text-[11px] font-mono text-zinc-400 dark:text-zinc-500">
                        Observed
                      </span>
                    </div>
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {forensicCase.actualReality.title || 'Actual Failing State'}
                    </h2>
                    <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {forensicCase.actualReality.summary}
                    </p>
                    <p className="pt-1 font-mono text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed break-words">
                      {forensicCase.actualReality.technicalProof}
                    </p>
                  </div>

                  {forensicCase.actualReality.metrics.length > 0 && (
                    <div className="grid grid-cols-3 gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                      {forensicCase.actualReality.metrics.map((m) => (
                        <div key={m.label} className="min-w-0">
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {m.label}
                          </p>
                          <p className="text-xs font-mono font-medium text-rose-700 dark:text-rose-400 tabular-nums truncate mt-0.5">
                            {m.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Blast Graph + What-If Counterfactual Simulator + Layer Inspector + Timeline */}
          <BlastGraphSimulator
            architectureStyle={forensicCase.blastGraph.architectureStyle}
            nodes={forensicCase.blastGraph.nodes}
            edges={forensicCase.blastGraph.edges}
            counterfactuals={forensicCase.counterfactuals}
            timeline={forensicCase.timeline}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
          />

          {/* 3-Tier Adaptive Fix Studio + Downloadable Fix Kits */}
          <FixStudio
            forensicCase={forensicCase}
            depth={depth}
            onCopyText={onCopyText}
            onDownloadComplete={(fileName) => onNotify('success', `Downloaded Fix Kit: ${fileName}`)}
          />
        </div>

        {/* RIGHT COLUMN */}
        <div className="min-w-0">
          <RightIntelColumn
            forensicCase={forensicCase}
            depth={depth}
            pivotingStepId={pivotingStepId}
            onRuleOutSuspect={onRuleOutSuspect}
            onRestoreSuspect={onRestoreSuspect}
            onResetSuspects={onResetSuspects}
            onToggleStep={onToggleStep}
            onResetSteps={onResetSteps}
            onPivotStep={onPivotStep}
            onCopyText={onCopyText}
            onNotify={onNotify}
          />
        </div>
      </div>
    </div>
  );
}
